using System.Text.Json;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Time;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Scheduling.Sessions;

public partial class SessionService
{
    public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct) =>
        _classRepository.GetSharedClassIdsAsync(classId, ct);

    private static void EnsureQualifiedSubstitute(Class cls, User coach)
    {
        if (coach.Id != cls.CoachId && !coach.TeachingSports.Any(s => s.Id == cls.Course.SportId && s.DeletedAt == null))
        {
            throw new BusinessException("HLV dạy thay chưa được gán bộ môn của lớp. Vào Nhân sự để gán môn trước.");
        }
    }

    private async Task<Room> ValidateSlotAsync(Session session, int roomId, DateTime newStart, DateTime newEnd, CancellationToken ct)
    {
        DateTime now = DateTime.UtcNow;
        // UC30 exception: end must be after start, duration 30-240 minutes, new time not in the past.
        if (newEnd <= newStart)
        {
            throw new BusinessException("Giờ kết thúc mới phải sau giờ bắt đầu.");
        }

        double durationMinutes = (newEnd - newStart).TotalMinutes;
        if (durationMinutes < MinSessionMinutes || durationMinutes > MaxSessionMinutes)
        {
            throw new BusinessException(
                $"Thời lượng buổi học phải từ {MinSessionMinutes} đến {MaxSessionMinutes} phút.");
        }

        if (newStart <= now)
        {
            throw new BusinessException("Thời điểm bắt đầu mới không được ở quá khứ.");
        }

        // FR-2.8 & FR-2.9: session must stay within a single Vietnam calendar day and not fall on a holiday.
        DateOnly newStartDate = ScheduleTimeHelper.ToVietnamDate(newStart);
        DateOnly newEndDate = ScheduleTimeHelper.ToVietnamDate(newEnd);
        if (newStartDate != newEndDate)
        {
            throw new BusinessException("Buổi học phải bắt đầu và kết thúc trong cùng một ngày theo giờ Việt Nam.");
        }

        bool fallsOnHoliday = await _holidayRepository.HasOverlapAsync(newStartDate, newEndDate, excludeId: null, ct);
        if (fallsOnHoliday)
        {
            throw new BusinessException("Ngày mới trùng ngày nghỉ lễ của trung tâm, vui lòng chọn ngày khác.");
        }

        // Enforce center opening hours for the new session slot.
        DateTime newStartVn = newStart + ScheduleTimeHelper.VietnamOffset;
        DateTime newEndVn = newEnd + ScheduleTimeHelper.VietnamOffset;
        string? openingHoursJson = await _classRepository.GetSettingStringAsync("center.opening_hours", ct);
        string? openingError = OpeningHoursHelper.ValidateSlot(
            openingHoursJson,
            ScheduleTimeHelper.ToIsoDayOfWeek(newStartDate),
            TimeOnly.FromDateTime(newStartVn),
            TimeOnly.FromDateTime(newEndVn));
        if (openingError != null)
        {
            throw new BusinessException(openingError);
        }

        Room newRoom = await SessionRoomRules.RequireEligibleAsync(_roomRepository, roomId, session.Class, ct);

        // FR-2.5: room/coach overlaps and room closures are never bypassed, even in an emergency.
        IReadOnlyList<RoomClosure> closures = await _roomClosureRepository.GetActiveOverlappingAsync(
            roomId, newStart, newEnd, ct);
        if (closures.Count > 0)
        {
            throw new ConflictException($"Phòng '{newRoom.Name}' đang bị chặn trong khung giờ này.");
        }

        bool hasConflict = await _roomClosureRepository.HasSessionConflictAsync(
            roomId, session.CoachId, newStart, newEnd, excludeSessionId: session.Id, ct);
        if (hasConflict)
        {
            throw new ConflictException("Khung giờ hoặc phòng mới bị trùng lịch phòng hoặc huấn luyện viên.");
        }

        string? conflict = await _classRepository.FindScheduleConflictAsync(session.ClassId, newStart, newEnd, session.Id, ct);
        if (conflict != null)
        {
            throw new ConflictException(conflict);
        }
        return newRoom;
    }

    public async Task<SessionCalendarItemDto> CreateAsync(CreateSessionRequest request, CancellationToken ct)
    {
        if (request.SessionType != SessionTypes.Extra && request.SessionType != SessionTypes.Makeup)
        {
            throw new BusinessException("Chọn buổi bổ sung hoặc buổi học bù.");
        }
        if ((request.SessionType == SessionTypes.Makeup) != request.MakeupForSessionId.HasValue ||
            (request.CancelOriginal && !request.MakeupForSessionId.HasValue))
        {
            throw new BusinessException("Chỉ buổi học bù mới cần chọn buổi gốc.");
        }

        string? reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
        bool requiresReason = request.CancelOriginal || request.IsEmergency;
        if ((requiresReason && reason == null) || reason?.Length is < 5 or > 500)
        {
            throw new BusinessException("Lý do phải từ 5 đến 500 ký tự.");
        }

        DateTime start = ScheduleTimeHelper.EnsureUtc(request.StartsAt);
        DateTime end = ScheduleTimeHelper.EnsureUtc(request.EndsAt);
        int newId = 0;
        await _unitOfWork.ExecuteInTransactionAsync(async token =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync("schedule", token);
            await _unitOfWork.AcquireAdvisoryLockAsync($"class-sessions:{request.ClassId}", token);
            Class? cls = await _classRepository.GetByIdForUpdateAsync(request.ClassId, token);
            if (cls == null || (cls.Status != ClassStatuses.Open && cls.Status != ClassStatuses.Ongoing))
            {
                throw new BusinessException("Chỉ thêm buổi vào lớp mở đăng ký hoặc đang diễn ra.");
            }
            DateTime now = DateTime.UtcNow;
            int hours = await _classRepository.GetSettingIntAsync("policy.modify_session_min_hours", 12, token);
            if (!request.IsEmergency && start < now.AddHours(hours))
            {
                throw new BusinessException($"Thêm buổi trước chưa đầy {hours} giờ cần xác nhận thay đổi sát giờ.");
            }
            User? coach = await _classRepository.GetActiveCoachAsync(request.CoachId, token);
            if (coach == null)
            {
                throw new BusinessException("Huấn luyện viên không hoạt động.");
            }
            EnsureQualifiedSubstitute(cls, coach);
            List<Notification> notices = new();
            if (request.MakeupForSessionId.HasValue)
            {
                Session? source = cls.Sessions.SingleOrDefault(s => s.Id == request.MakeupForSessionId);
                if (source == null || cls.Sessions.Any(s => s.MakeupForSessionId == source.Id && s.Status != SessionStatuses.Cancelled))
                {
                    throw new BusinessException("Buổi gốc không thuộc lớp hoặc đã được xếp bù.");
                }
                if (request.CancelOriginal)
                {
                    EnsureSessionNotStarted(source, now, "Buổi gốc phải chưa bắt đầu.");
                    if (!request.IsEmergency && source.StartsAt < now.AddHours(hours))
                    {
                        throw new BusinessException("Hủy sát giờ cần xác nhận thay đổi sát giờ.");
                    }
                    source.Status = SessionStatuses.Cancelled;
                    source.CancelReason = reason;
                    source.IsEmergency = request.IsEmergency;
                    notices.AddRange(NotifyParticipants(source, "SESSION_CANCELLED", $"Hủy buổi {source.SeqNo} lớp {cls.Name}",
                        $"{ScheduleTimeHelper.DescribeSlot(source.StartsAt, source.EndsAt, source.Room.Name)}. Lý do: {reason}", now));
                    _sessionRepository.AddAuditLog(new AuditLog
                    {
                        ActorId = _currentUser.UserId,
                        Action = "SESSION_CANCELLED",
                        EntityType = "SESSION",
                        EntityId = source.Id.ToString(),
                        Reason = reason,
                        CreatedAt = now
                    });
                    await _unitOfWork.SaveChangesAsync(token);
                }
                if (source.Status != SessionStatuses.Cancelled)
                {
                    throw new BusinessException("Chỉ xếp bù cho buổi đã hủy.");
                }
            }

            Session added = new()
            {
                Class = cls,
                ClassId = cls.Id,
                RoomId = request.RoomId,
                CoachId = request.CoachId,
                IsSubstitute = request.CoachId != cls.CoachId,
                StartsAt = start,
                EndsAt = end,
                Status = SessionStatuses.Scheduled,
                SessionType = request.SessionType,
                MakeupForSessionId = request.MakeupForSessionId,
                IsEmergency = request.IsEmergency,
                SeqNo = checked((short)(cls.Sessions.Select(s => (int)s.SeqNo).DefaultIfEmpty().Max() + 1))
            };
            Room room = await ValidateSlotAsync(added, request.RoomId, start, end, token);
            cls.Sessions.Add(added);
            SyncClassDateBounds(cls);
            string label = request.SessionType == SessionTypes.Makeup ? "Học bù" : "Học bổ sung";
            notices.AddRange(NotifyParticipants(added, "SESSION_ADDED", $"{label} lớp {cls.Name}",
                ScheduleTimeHelper.DescribeSlot(start, end, room.Name), now));
            await _unitOfWork.SaveChangesAsync(token);
            newId = added.Id;
            _sessionRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "SESSION_ADDED",
                EntityType = "SESSION",
                EntityId = newId.ToString(),
                Reason = reason,
                CreatedAt = now,
                NewValues = JsonSerializer.Serialize(request, ScmsJsonOptions.Default)
            });
            await SaveAndEnqueueEmailsAsync(notices, token);
        }, ct);
        Session? saved = await _sessionRepository.GetByIdDetailAsync(newId, ct);
        return SessionCalendarItemDto.From(saved ?? throw new NotFoundException("Không tìm thấy buổi vừa tạo."));
    }
}
