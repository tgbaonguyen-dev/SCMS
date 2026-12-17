using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Training.Core;

public class TrainingCoreService : ITrainingCoreService
{
    private readonly ITrainingCoreRepository _trainingRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateTrainingPlanRequest> _createPlanValidator;
    private readonly IValidator<UpdateTrainingPlanRequest> _updatePlanValidator;
    private readonly IValidator<CreateProgressNoteRequest> _createNoteValidator;
    private readonly IValidator<UpdateProgressNoteRequest> _updateNoteValidator;
    private readonly IValidator<SaveSessionResultsRequest> _saveResultsValidator;
    private readonly ILogger<TrainingCoreService> _logger;
    private readonly IPermissionChecker _permissionChecker;

    public TrainingCoreService(
        ITrainingCoreRepository trainingRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateTrainingPlanRequest> createPlanValidator,
        IValidator<UpdateTrainingPlanRequest> updatePlanValidator,
        IValidator<CreateProgressNoteRequest> createNoteValidator,
        IValidator<UpdateProgressNoteRequest> updateNoteValidator,
        IValidator<SaveSessionResultsRequest> saveResultsValidator,
        ILogger<TrainingCoreService> logger,
        IPermissionChecker? permissionChecker = null)
    {
        _trainingRepository = trainingRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createPlanValidator = createPlanValidator;
        _updatePlanValidator = updatePlanValidator;
        _createNoteValidator = createNoteValidator;
        _updateNoteValidator = updateNoteValidator;
        _saveResultsValidator = saveResultsValidator;
        _logger = logger;
        _permissionChecker = permissionChecker ?? AllowAllPermissionChecker.Instance;
    }

    public async Task<SessionAttendanceResponse> GetSessionAttendancesAsync(int sessionId, CancellationToken ct = default)
    {
        Session? session = await _trainingRepository.GetSessionWithRosterAndAttendanceAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        EnsureCoachOwnsSession(session);
        string cutoffTime = await _trainingRepository.GetSettingStringAsync("training.attendance_cutoff_time", "23:59", ct);
        return BuildAttendanceResponse(session, cutoffTime);
    }

    public async Task<SessionAttendanceResponse> SaveSessionAttendancesAsync(
        int sessionId,
        SaveAttendancesRequest request,
        CancellationToken ct = default)
    {
        if (request.Items == null || request.Items.Count == 0)
        {
            throw new BusinessException("Danh sách điểm danh không được để trống.");
        }

        if (request.Items.Any(i => i == null))
        {
            throw new BusinessException("Phần tử trong danh sách điểm danh không được để trống.");
        }

        if (request.Items.Select(i => i.MemberId).Distinct().Count() != request.Items.Count)
        {
            throw new BusinessException("Danh sách điểm danh có học viên bị trùng lặp.");
        }

        SessionAttendanceResponse response = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            // E01: Serialize attendance and session-result writes for the same session.
            await _unitOfWork.AcquireAdvisoryLockAsync($"session-training:{sessionId}", innerCt);

            Session? session = await _trainingRepository.GetSessionWithRosterAndAttendanceForUpdateAsync(sessionId, innerCt);
            if (session == null)
            {
                throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
            }

            EnsureCoachOwnsSession(session);
            DateTime now = DateTime.UtcNow;
            string cutoffTime = await _trainingRepository.GetSettingStringAsync("training.attendance_cutoff_time", "23:59", innerCt);
            bool isOverride = EnforceRecordingWindow(session, request.OverrideReason, now, cutoffTime);

            HashSet<int> enrolledIds = session.Class.Enrollments.Select(e => e.MemberId).ToHashSet();
            Dictionary<int, Attendance> existingByMember = session.Attendances.ToDictionary(a => a.MemberId);
            var oldValues = new Dictionary<int, string?>();
            var newValues = new Dictionary<int, string>();

            HashSet<int> memberIdsWithResult = session.SessionResults.Select(r => r.MemberId).ToHashSet();

            foreach (AttendanceItemInput item in request.Items)
            {
                if (string.IsNullOrWhiteSpace(item.Status))
                {
                    throw new BusinessException("Trạng thái điểm danh chỉ nhận PRESENT, LATE hoặc ABSENT.");
                }

                string status = item.Status.Trim().ToUpperInvariant();
                if (!AttendanceStatuses.IsValid(status))
                {
                    throw new BusinessException("Trạng thái điểm danh chỉ nhận PRESENT, LATE hoặc ABSENT.");
                }

                if (!enrolledIds.Contains(item.MemberId))
                {
                    throw new BusinessException($"Học viên mã {item.MemberId} không nằm trong danh sách lớp.");
                }

                if (status == AttendanceStatuses.Absent && memberIdsWithResult.Contains(item.MemberId))
                {
                    throw new BusinessException(
                        $"Học viên mã {item.MemberId} đã có kết quả buổi học, không thể đổi điểm danh sang Vắng.");
                }

                oldValues[item.MemberId] = existingByMember.TryGetValue(item.MemberId, out Attendance? old) ? old.Status : null;
                newValues[item.MemberId] = status;

                if (existingByMember.TryGetValue(item.MemberId, out Attendance? existing))
                {
                    existing.Status = status;
                    existing.RecordedBy = _currentUser.UserId;
                    existing.RecordedAt = now;
                }
                else
                {
                    var created = new Attendance
                    {
                        SessionId = sessionId,
                        MemberId = item.MemberId,
                        Status = status,
                        RecordedBy = _currentUser.UserId,
                        RecordedAt = now
                    };
                    _trainingRepository.AddAttendance(created);
                    if (!session.Attendances.Contains(created))
                    {
                        session.Attendances.Add(created);
                    }
                    existingByMember[item.MemberId] = created;
                }
            }

            if (isOverride)
            {
                // BR-12: edits after the cutoff are audit-logged with old values, new values and reason.
                AddOverrideAuditLog(
                    "ATTENDANCE_OVERRIDE",
                    sessionId,
                    JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
                    JsonSerializer.Serialize(newValues, ScmsJsonOptions.Default),
                    request.OverrideReason,
                    now);
            }

            await _unitOfWork.SaveChangesAsync(innerCt);
            response = BuildAttendanceResponse(session, cutoffTime);
        }, ct);

        _logger.LogInformation("Saved {Count} attendance records for session {SessionId}", request.Items.Count, sessionId);

        return response;
    }

    public async Task<SessionResultsResponse> GetSessionResultsAsync(int sessionId, CancellationToken ct = default)
    {
        Session? session = await _trainingRepository.GetSessionWithRosterAndResultsAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        EnsureCoachOwnsSession(session);
        string cutoffTime = await _trainingRepository.GetSettingStringAsync("training.attendance_cutoff_time", "23:59", ct);
        return BuildResultsResponse(session, cutoffTime);
    }

    public async Task<SessionResultsResponse> SaveSessionResultsAsync(
        int sessionId,
        SaveSessionResultsRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_saveResultsValidator, request, ct);

        SessionResultsResponse response = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            // E01: Serialize attendance and session-result writes for the same session.
            await _unitOfWork.AcquireAdvisoryLockAsync($"session-training:{sessionId}", innerCt);

            Session? session = await _trainingRepository.GetSessionWithRosterAndResultsForUpdateAsync(sessionId, innerCt);
            if (session == null)
            {
                throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
            }

            EnsureCoachOwnsSession(session);
            DateTime now = DateTime.UtcNow;
            string cutoffTime = await _trainingRepository.GetSettingStringAsync("training.attendance_cutoff_time", "23:59", innerCt);
            bool isOverride = EnforceRecordingWindow(session, request.OverrideReason, now, cutoffTime);

            // UC43 exception 1: results can only be recorded after attendance was taken.
            if (session.Attendances.Count == 0)
            {
                throw new BusinessException("Vui lòng điểm danh trước khi ghi kết quả.");
            }

            var seenMembers = new HashSet<int>();
            foreach (SessionResultItemInput item in request.Items)
            {
                if (!seenMembers.Add(item.MemberId))
                {
                    throw new BusinessException($"Học viên mã {item.MemberId} bị trùng trong danh sách kết quả.");
                }
            }

            HashSet<int> enrolledIds = session.Class.Enrollments.Select(e => e.MemberId).ToHashSet();
            Dictionary<int, Attendance> attendanceByMember = session.Attendances.ToDictionary(a => a.MemberId);
            Dictionary<int, SessionResult> existingByMember = session.SessionResults.ToDictionary(r => r.MemberId);
            var oldValues = new Dictionary<int, object?>();
            var newValues = new Dictionary<int, object>();

            foreach (SessionResultItemInput item in request.Items)
            {
                if (item.CompletionLevel < 1 || item.CompletionLevel > 5)
                {
                    throw new BusinessException("Mức độ hoàn thành phải từ 1 đến 5.");
                }

                if (!enrolledIds.Contains(item.MemberId))
                {
                    throw new BusinessException($"Học viên mã {item.MemberId} không nằm trong danh sách lớp.");
                }

                // FR-4.6: results are recorded only for members marked PRESENT or LATE.
                bool attended = attendanceByMember.TryGetValue(item.MemberId, out Attendance? attendance)
                    && (attendance.Status == AttendanceStatuses.Present || attendance.Status == AttendanceStatuses.Late);
                if (!attended)
                {
                    throw new BusinessException($"Học viên mã {item.MemberId} không có mặt trong buổi này, không thể ghi kết quả.");
                }

                if (item.Metrics != null && item.Metrics.Count > 10)
                {
                    throw new BusinessException("Mỗi học viên có tối đa 10 chỉ số trong một buổi.");
                }

                string? metricsJson = item.Metrics != null
                    ? JsonSerializer.Serialize(item.Metrics, ScmsJsonOptions.Default)
                    : null;
                string? note = string.IsNullOrWhiteSpace(item.Notes) ? null : item.Notes.Trim();

                oldValues[item.MemberId] = existingByMember.TryGetValue(item.MemberId, out SessionResult? old)
                    ? new { completionLevel = old.CompletionLevel, note = old.Note, metrics = old.Metrics }
                    : null;
                newValues[item.MemberId] = new { completionLevel = item.CompletionLevel, note, metrics = metricsJson };

                if (existingByMember.TryGetValue(item.MemberId, out SessionResult? existing))
                {
                    existing.CompletionLevel = item.CompletionLevel;
                    existing.Note = note;
                    existing.Metrics = metricsJson;
                    existing.RecordedBy = _currentUser.UserId;
                    existing.RecordedAt = now;
                }
                else
                {
                    var created = new SessionResult
                    {
                        SessionId = sessionId,
                        MemberId = item.MemberId,
                        CompletionLevel = item.CompletionLevel,
                        Note = note,
                        Metrics = metricsJson,
                        RecordedBy = _currentUser.UserId,
                        RecordedAt = now
                    };
                    _trainingRepository.AddSessionResult(created);
                    if (!session.SessionResults.Contains(created))
                    {
                        session.SessionResults.Add(created);
                    }
                    existingByMember[item.MemberId] = created;
                }
            }

            if (isOverride)
            {
                // BR-12: edits after the cutoff are audit-logged with old values, new values and reason.
                AddOverrideAuditLog(
                    "SESSION_RESULT_OVERRIDE",
                    sessionId,
                    JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
                    JsonSerializer.Serialize(newValues, ScmsJsonOptions.Default),
                    request.OverrideReason,
                    now);
            }

            await _unitOfWork.SaveChangesAsync(innerCt);
            response = BuildResultsResponse(session, cutoffTime);
        }, ct);

        _logger.LogInformation("Saved {Count} session results for session {SessionId}", request.Items.Count, sessionId);

        return response;
    }

    public async Task<IReadOnlyList<TrainingPlanDto>> GetTrainingPlansAsync(
        int classId,
        int? memberId,
        CancellationToken ct = default)
    {
        await EnsureCanReadClassAsync(classId, ct);

        bool isMember = _currentUser.RoleCode == RoleCodes.Member;
        int? effectiveMemberId = isMember ? _currentUser.UserId : memberId;

        IReadOnlyList<TrainingPlan> plans = await _trainingRepository.GetTrainingPlansAsync(
            classId, effectiveMemberId, restrictToMemberId: isMember, ct);

        return plans.Select(TrainingPlanDto.From).ToList();
    }

    public async Task<TrainingPlanDto> CreateTrainingPlanAsync(
        int classId,
        CreateTrainingPlanRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createPlanValidator, request, ct);

        Class? cls = await _trainingRepository.GetClassForTrainingAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        EnsureCoachOwnsClass(cls);
        EnsureClassAllowsPlanChanges(cls);

        string scope = request.Scope.Trim().ToUpperInvariant();
        int? targetMemberId = scope == "MEMBER" ? request.MemberId : null;
        if (targetMemberId.HasValue && !cls.Enrollments.Any(e => e.MemberId == targetMemberId.Value))
        {
            throw new BusinessException($"Học viên mã {targetMemberId.Value} chưa ghi danh vào lớp này.");
        }

        DateOnly effectiveFrom = request.EffectiveDate;
        if (!request.EffectiveTo.HasValue)
        {
            throw new BusinessException("Vui lòng nhập ngày kết thúc hiệu lực của kế hoạch tập.");
        }
        DateOnly effectiveTo = request.EffectiveTo.Value;
        EnsureEffectiveRangeInsideClass(cls, effectiveFrom, effectiveTo);

        DateTime now = DateTime.UtcNow;
        var plan = new TrainingPlan
        {
            ClassId = classId,
            MemberId = targetMemberId,
            CreatedBy = _currentUser.UserId,
            CreatedAt = now
        };
        plan.TrainingPlanVersions.Add(new TrainingPlanVersion
        {
            VersionNo = 1,
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            EffectiveFrom = effectiveFrom,
            EffectiveTo = effectiveTo,
            CreatedBy = _currentUser.UserId,
            CreatedAt = now
        });

        _trainingRepository.AddTrainingPlan(plan);

        // UC44: notify enrolled members who are allowed to view this new training plan.
        List<int> recipientIds = BuildPlanNotificationRecipients(cls.Enrollments, targetMemberId);
        AddTrainingPlanNotifications(recipientIds, classId, request.Title.Trim(), isUpdate: false, now);

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Created training plan {PlanId} (v1) for class {ClassId}", plan.Id, classId);

        TrainingPlan? refreshed = await _trainingRepository.GetTrainingPlanWithVersionsAsync(plan.Id, ct);
        return TrainingPlanDto.From(refreshed ?? plan);
    }

    public async Task<TrainingPlanDto> UpdateTrainingPlanAsync(
        int planId,
        UpdateTrainingPlanRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updatePlanValidator, request, ct);

        TrainingPlanDto result = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"training-plan:{planId}", innerCt);

            TrainingPlan? plan = await _trainingRepository.GetTrainingPlanWithVersionsForUpdateAsync(planId, innerCt);
            if (plan == null)
            {
                throw new NotFoundException($"Không tìm thấy kế hoạch tập với mã {planId}.");
            }

            EnsureCoachOwnsClass(plan.Class);
            EnsureClassAllowsPlanChanges(plan.Class);

            int nextVersion = plan.TrainingPlanVersions.Select(v => v.VersionNo).DefaultIfEmpty(0).Max() + 1;
            DateOnly effectiveFrom = request.EffectiveDate;
            if (!request.EffectiveTo.HasValue)
            {
                throw new BusinessException("Vui lòng nhập ngày kết thúc hiệu lực của kế hoạch tập.");
            }
            DateOnly effectiveTo = request.EffectiveTo.Value;
            EnsureEffectiveRangeInsideClass(plan.Class, effectiveFrom, effectiveTo);

            DateTime now = DateTime.UtcNow;
            string trimmedTitle = request.Title.Trim();
            var version = new TrainingPlanVersion
            {
                PlanId = plan.Id,
                VersionNo = nextVersion,
                Title = trimmedTitle,
                Content = request.Content.Trim(),
                EffectiveFrom = effectiveFrom,
                EffectiveTo = effectiveTo,
                CreatedBy = _currentUser.UserId,
                CreatedAt = now
            };

            _trainingRepository.AddTrainingPlanVersion(version);
            if (!plan.TrainingPlanVersions.Contains(version))
            {
                plan.TrainingPlanVersions.Add(version);
            }

            // UC44: notify members who can see this plan that a new version was published.
            IReadOnlyList<int> recipientIds = plan.MemberId.HasValue
                ? [plan.MemberId.Value]
                : await _trainingRepository.GetEnrolledMemberIdsAsync(plan.ClassId, innerCt);
            AddTrainingPlanNotifications(recipientIds, plan.ClassId, trimmedTitle, isUpdate: true, now);

            await _unitOfWork.SaveChangesAsync(innerCt);

            _logger.LogInformation("Created training plan {PlanId} version v{VersionNo}", plan.Id, nextVersion);

            result = TrainingPlanDto.From(plan);
        }, ct);

        return result;
    }

    public async Task DeleteTrainingPlanAsync(int planId, CancellationToken ct = default)
    {
        TrainingPlan? plan = await _trainingRepository.GetTrainingPlanWithVersionsForUpdateAsync(planId, ct);
        if (plan == null)
        {
            throw new NotFoundException($"Không tìm thấy kế hoạch tập với mã {planId}.");
        }

        EnsureCoachOwnsClass(plan.Class);
        EnsureClassAllowsPlanChanges(plan.Class);

        plan.DeletedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted training plan {PlanId} in class {ClassId}", plan.Id, plan.ClassId);
    }

    public async Task<IReadOnlyList<TrainingPlanVersionDto>> GetTrainingPlanVersionsAsync(
        int planId,
        CancellationToken ct = default)
    {
        TrainingPlan? plan = await _trainingRepository.GetTrainingPlanWithVersionsAsync(planId, ct);
        if (plan == null)
        {
            throw new NotFoundException($"Không tìm thấy kế hoạch tập với mã {planId}.");
        }

        await TrainingReadAccess.EnsureCanReadClassAsync(plan.ClassId, plan.Class.CoachId, _currentUser, _trainingRepository, ct);

        if (_currentUser.RoleCode == RoleCodes.Member && plan.MemberId.HasValue && plan.MemberId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền xem kế hoạch cá nhân của học viên khác.");
        }

        IEnumerable<TrainingPlanVersion> versions = plan.TrainingPlanVersions.OrderByDescending(v => v.VersionNo);

        // UC47: a member only sees the current (latest) version; the history is for coaches and managers.
        if (_currentUser.RoleCode == RoleCodes.Member)
        {
            versions = versions.Take(1);
        }

        return versions.Select(TrainingPlanVersionDto.From).ToList();
    }

    public async Task<PagedResult<ProgressNoteDto>> GetProgressNotesAsync(
        int classId,
        int? memberId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        await EnsureCanReadClassAsync(classId, ct);

        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        // NFR-1: a member only sees their own progress notes.
        int? effectiveMember = _currentUser.RoleCode == RoleCodes.Member ? _currentUser.UserId : memberId;

        var (items, totalCount) = await _trainingRepository.GetProgressNotesPagedAsync(
            classId, effectiveMember, safePage, safePageSize, ct);

        return new PagedResult<ProgressNoteDto>(
            items.Select(ProgressNoteDto.From).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<ProgressNoteDto> CreateProgressNoteAsync(
        int classId,
        CreateProgressNoteRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createNoteValidator, request, ct);

        Class? cls = await _trainingRepository.GetClassForTrainingAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        EnsureCoachOwnsClass(cls);

        if (cls.Status == ClassStatuses.Cancelled || cls.Status == ClassStatuses.Draft)
        {
            throw new BusinessException("Không thể thêm nhận xét cho lớp ở trạng thái Nháp hoặc Đã hủy.");
        }

        // UC45 precondition: the member must have a paid (ENROLLED) enrollment in this class.
        if (!cls.Enrollments.Any(e => e.MemberId == request.MemberId))
        {
            throw new BusinessException($"Học viên mã {request.MemberId} chưa ghi danh vào lớp này.");
        }

        DateTime now = DateTime.UtcNow;
        string trimmedContent = request.Content.Trim();
        var note = new ProgressNote
        {
            ClassId = classId,
            MemberId = request.MemberId,
            CoachId = _currentUser.UserId,
            Content = trimmedContent,
            CreatedAt = now
        };

        _trainingRepository.AddProgressNote(note);

        // UC45: send an in-app notification to the member about the new progress note.
        var notification = new Notification
        {
            UserId = request.MemberId,
            EventType = "PROGRESS_NOTE_CREATED",
            Title = "Nhận xét tiến độ mới",
            Content = BuildNotificationPreview(trimmedContent, 200),
            Link = $"/member/my-classes/{classId}",
            CreatedAt = now
        };
        _trainingRepository.AddNotifications([notification]);

        await _unitOfWork.SaveChangesAsync(ct);

        ProgressNote? refreshed = await _trainingRepository.GetProgressNoteForUpdateAsync(note.Id, ct);
        return ProgressNoteDto.From(refreshed ?? note);
    }

    public async Task<ProgressNoteDto> UpdateProgressNoteAsync(
        int id,
        UpdateProgressNoteRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateNoteValidator, request, ct);

        ProgressNote? note = await _trainingRepository.GetProgressNoteForUpdateAsync(id, ct);
        if (note == null)
        {
            throw new NotFoundException($"Không tìm thấy nhận xét tiến độ với mã {id}.");
        }

        // FR-4.11: only the coach who wrote the progress note may edit it.
        if (note.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Chỉ huấn luyện viên tạo nhận xét mới được sửa nhận xét này.");
        }

        EnsureProgressNoteStillEditable(note);

        note.Content = request.Content.Trim();
        note.UpdatedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync(ct);

        return ProgressNoteDto.From(note);
    }

    public async Task DeleteProgressNoteAsync(int id, CancellationToken ct = default)
    {
        ProgressNote? note = await _trainingRepository.GetProgressNoteForUpdateAsync(id, ct);
        if (note == null)
        {
            throw new NotFoundException($"Không tìm thấy nhận xét tiến độ với mã {id}.");
        }

        // FR-4.11: only the coach who wrote the progress note may delete it.
        if (note.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Chỉ huấn luyện viên tạo nhận xét mới được xóa nhận xét này.");
        }

        EnsureProgressNoteStillEditable(note);

        note.DeletedAt = DateTime.UtcNow;
        await _unitOfWork.SaveChangesAsync(ct);
    }

    public async Task<ClassMemberProfileDto> GetClassMemberProfileAsync(
        int classId,
        int memberId,
        CancellationToken ct = default)
    {
        // Check class access first (403) so a coach cannot probe which members are in another class (404).
        Class? cls = await _trainingRepository.GetClassForTrainingAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        if (_currentUser.RoleCode == RoleCodes.Coach && cls.CoachId != _currentUser.UserId)
        {
            // A substitute coach may open the member card only on the day they teach this class (UC34, UC45).
            DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
            bool isSubstituteToday = await _trainingRepository.IsSubstituteCoachBetweenAsync(
                classId,
                _currentUser.UserId,
                ScheduleTimeHelper.VietnamDayStartUtc(todayVn),
                ScheduleTimeHelper.VietnamDayEndExclusiveUtc(todayVn),
                ct);
            if (!isSubstituteToday)
            {
                throw new ForbiddenException("Bạn chỉ có quyền xem học viên của lớp mình phụ trách.");
            }
        }

        Enrollment? enrollment = await _trainingRepository.GetEnrolledMemberWithProfileAsync(classId, memberId, ct);
        if (enrollment == null)
        {
            throw new NotFoundException($"Không tìm thấy học viên mã {memberId} trong lớp {classId}.");
        }

        bool isManager = _currentUser.RoleCode == RoleCodes.Manager;
        bool includeInjury = isManager || await _permissionChecker.HasPermissionAsync("injury.view", ct);
        bool includeHealth = isManager || await _permissionChecker.HasPermissionAsync("health.view", ct);
        return ClassMemberProfileDto.From(enrollment, includeInjury, includeHealth);
    }

    /// <summary>
    /// BR-12 cutoff: configured time (default 23:59 Vietnam time) of the day the session takes place.
    /// Returns the first UTC instant after the cutoff.
    /// </summary>
    public static DateTime GetRecordingCutoffUtc(Session session, string cutoffTimeText = "23:59")
    {
        DateOnly sessionDateVn = ScheduleTimeHelper.ToVietnamDate(session.StartsAt);
        if (TimeOnly.TryParseExact(cutoffTimeText.Trim(), "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out TimeOnly parsed) &&
            parsed != new TimeOnly(23, 59))
        {
            return ScheduleTimeHelper.ToUtcFromVietnamLocal(sessionDateVn, parsed).AddMinutes(1);
        }

        return ScheduleTimeHelper.VietnamDayEndExclusiveUtc(sessionDateVn);
    }

    /// <summary>
    /// UC42/UC43: attendance and results can be recorded without override only when the session
    /// is not cancelled, has started, is not locked and the configured cutoff has not passed.
    /// </summary>
    public static bool IsSessionEditable(Session session, DateTime nowUtc, string cutoffTimeText = "23:59")
    {
        if (session.Status == SessionStatuses.Cancelled || session.Status == SessionStatuses.Draft)
        {
            return false;
        }

        if (session.AttendanceLockedAt.HasValue)
        {
            return false;
        }

        DateTime startsAtUtc = ScheduleTimeHelper.EnsureUtc(session.StartsAt);
        if (nowUtc < startsAtUtc)
        {
            return false;
        }

        return nowUtc < GetRecordingCutoffUtc(session, cutoffTimeText);
    }

    private async Task EnsureCanReadClassAsync(int classId, CancellationToken ct)
    {
        int? classCoachId = await _trainingRepository.GetClassCoachIdAsync(classId, ct);
        if (classCoachId == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        await TrainingReadAccess.EnsureCanReadClassAsync(classId, classCoachId.Value, _currentUser, _trainingRepository, ct);
    }

    private void EnsureCoachOwnsSession(Session session)
    {
        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return;
        }

        bool isAssignedCoach = _currentUser.RoleCode == RoleCodes.Coach
            && (session.CoachId == _currentUser.UserId || session.Class.CoachId == _currentUser.UserId);
        if (!isAssignedCoach)
        {
            throw new ForbiddenException("Bạn chỉ có quyền điểm danh và ghi kết quả cho buổi học mình phụ trách.");
        }
    }

    private void EnsureCoachOwnsClass(Class cls)
    {
        if (_currentUser.RoleCode == RoleCodes.Coach && cls.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn chỉ có quyền thao tác với lớp học mình phụ trách.");
        }
    }

    // UC44 exception 4: plans of FINISHED or CANCELLED classes are read-only.
    private static void EnsureClassAllowsPlanChanges(Class cls)
    {
        if (cls.Status == ClassStatuses.Finished || cls.Status == ClassStatuses.Cancelled)
        {
            throw new BusinessException("Lớp đã kết thúc hoặc đã hủy, kế hoạch tập chỉ được xem.");
        }
    }

    // UC44 exception 2: effective dates must stay inside the class date range.
    private static void EnsureEffectiveRangeInsideClass(Class cls, DateOnly effectiveFrom, DateOnly effectiveTo)
    {
        if (effectiveTo < effectiveFrom)
        {
            throw new BusinessException("Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.");
        }

        if (effectiveFrom < cls.StartDate || effectiveTo > cls.EndDate)
        {
            throw new BusinessException("Ngày hiệu lực phải nằm trong thời gian của lớp.");
        }
    }

    // UC45: a coach may edit or delete their own note only within 24 hours after writing it.
    private void EnsureProgressNoteStillEditable(ProgressNote note)
    {
        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return;
        }

        if (DateTime.UtcNow > ScheduleTimeHelper.EnsureUtc(note.CreatedAt).AddHours(24))
        {
            throw new BusinessException("Nhận xét đã cố định, không thể sửa hoặc xóa.");
        }
    }

    /// <summary>
    /// Applies the UC42/UC43 recording window. Returns true when this save is a MANAGER override after the cutoff.
    /// </summary>
    private bool EnforceRecordingWindow(Session session, string? overrideReason, DateTime nowUtc, string cutoffTimeText)
    {
        if (session.Status == SessionStatuses.Cancelled)
        {
            throw new BusinessException("Buổi học đã hủy.");
        }

        if (session.Status == SessionStatuses.Draft)
        {
            throw new BusinessException("Buổi học chưa được lên lịch.");
        }

        // Nobody (including MANAGER) may record before the session starts.
        if (nowUtc < ScheduleTimeHelper.EnsureUtc(session.StartsAt))
        {
            throw new BusinessException("Chưa đến giờ học.");
        }

        if (IsSessionEditable(session, nowUtc, cutoffTimeText))
        {
            // FR-4.11 / UC42 / UC43: Manager only edits after cutoff (override), not before cutoff.
            if (_currentUser.RoleCode == RoleCodes.Manager)
            {
                throw new ForbiddenException("Quản lý chỉ được chỉnh sửa điểm danh/kết quả sau hạn chốt cuối ngày học.");
            }

            return false;
        }

        // BR-12: after cutoff on session day, only MANAGER may override with an explicit reason.
        if (_currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException($"Đã quá hạn chốt điểm danh/kết quả ({cutoffTimeText} ngày học). Chỉ Quản lý mới được sửa.");
        }

        string reason = overrideReason == null ? string.Empty : overrideReason.Trim();
        if (reason.Length < 5 || reason.Length > 500)
        {
            throw new BusinessException("Đã quá hạn chốt. Quản lý bắt buộc nhập lý do sửa (overrideReason) từ 5 đến 500 ký tự.");
        }

        return true;
    }

    private void AddOverrideAuditLog(
        string action,
        int sessionId,
        string oldValuesJson,
        string newValuesJson,
        string? reason,
        DateTime now)
    {
        _trainingRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = action,
            EntityType = "SESSION",
            EntityId = sessionId.ToString(CultureInfo.InvariantCulture),
            OldValues = oldValuesJson,
            NewValues = newValuesJson,
            Reason = reason?.Trim(),
            CreatedAt = now
        });
    }

    private static SessionAttendanceResponse BuildAttendanceResponse(Session session, string cutoffTimeText)
    {
        Dictionary<int, Attendance> map = session.Attendances.ToDictionary(a => a.MemberId);
        List<SessionAttendanceItemDto> items = session.Class.Enrollments
            .OrderBy(e => e.Member?.FullName)
            .Select(e =>
            {
                map.TryGetValue(e.MemberId, out Attendance? att);
                return new SessionAttendanceItemDto
                {
                    MemberId = e.MemberId,
                    MemberName = e.Member?.FullName ?? string.Empty,
                    MemberCode = e.Member?.MemberProfile?.MemberCode,
                    AvatarUrl = e.Member?.MemberProfile?.AvatarUrl,
                    Status = att?.Status,
                    RecordedAt = att?.RecordedAt
                };
            })
            .ToList();

        return new SessionAttendanceResponse
        {
            SessionId = session.Id,
            IsEditable = IsSessionEditable(session, DateTime.UtcNow, cutoffTimeText),
            Items = items
        };
    }

    private static SessionResultsResponse BuildResultsResponse(Session session, string cutoffTimeText)
    {
        Dictionary<int, SessionResult> map = session.SessionResults.ToDictionary(r => r.MemberId);
        List<SessionResultItemDto> items = session.Class.Enrollments
            .OrderBy(e => e.Member?.FullName)
            .Select(e =>
            {
                map.TryGetValue(e.MemberId, out SessionResult? res);
                List<SessionResultMetricDto> metrics = !string.IsNullOrWhiteSpace(res?.Metrics)
                    ? JsonSerializer.Deserialize<List<SessionResultMetricDto>>(res.Metrics, ScmsJsonOptions.Default) ?? []
                    : [];

                return new SessionResultItemDto
                {
                    MemberId = e.MemberId,
                    MemberName = e.Member?.FullName ?? string.Empty,
                    CompletionLevel = res?.CompletionLevel,
                    Notes = res?.Note,
                    Metrics = metrics,
                    RecordedAt = res?.RecordedAt
                };
            })
            .ToList();

        return new SessionResultsResponse
        {
            SessionId = session.Id,
            IsEditable = IsSessionEditable(session, DateTime.UtcNow, cutoffTimeText),
            Items = items
        };
    }

    private static List<int> BuildPlanNotificationRecipients(
        ICollection<Enrollment> enrollments,
        int? targetMemberId)
    {
        if (targetMemberId.HasValue)
        {
            return [targetMemberId.Value];
        }

        var recipientIds = new HashSet<int>();
        foreach (Enrollment enrollment in enrollments)
        {
            recipientIds.Add(enrollment.MemberId);
        }

        return recipientIds.ToList();
    }

    private void AddTrainingPlanNotifications(
        IEnumerable<int> recipientIds,
        int classId,
        string planTitle,
        bool isUpdate,
        DateTime nowUtc)
    {
        string eventType = isUpdate ? "TRAINING_PLAN_UPDATED" : "TRAINING_PLAN_CREATED";
        string notificationTitle = isUpdate ? "Kế hoạch tập được cập nhật" : "Kế hoạch tập mới";
        string notificationContent = isUpdate
            ? $"Kế hoạch \"{planTitle}\" vừa được cập nhật."
            : $"Huấn luyện viên vừa tạo kế hoạch \"{planTitle}\".";

        var notifications = new List<Notification>();
        foreach (int memberId in recipientIds)
        {
            notifications.Add(new Notification
            {
                UserId = memberId,
                EventType = eventType,
                Title = notificationTitle,
                Content = notificationContent,
                Link = $"/member/my-classes/{classId}",
                CreatedAt = nowUtc
            });
        }

        if (notifications.Count > 0)
        {
            _trainingRepository.AddNotifications(notifications);
        }
    }

    private static string BuildNotificationPreview(string text, int maxLength)
    {
        if (text.Length <= maxLength)
        {
            return text;
        }

        return text[..maxLength] + "...";
    }
}
