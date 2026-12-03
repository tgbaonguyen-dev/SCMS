using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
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
    private readonly ILogger<TrainingCoreService> _logger;

    public TrainingCoreService(
        ITrainingCoreRepository trainingRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateTrainingPlanRequest> createPlanValidator,
        ILogger<TrainingCoreService> logger)
    {
        _trainingRepository = trainingRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createPlanValidator = createPlanValidator;
        _logger = logger;
    }

    public async Task<SessionAttendanceResponse> GetSessionAttendancesAsync(int sessionId, CancellationToken ct = default)
    {
        Session? session = await _trainingRepository.GetSessionWithRosterAndAttendanceAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        EnsureCoachOwnsSession(session);
        return BuildAttendanceResponse(session);
    }

    public async Task<SessionAttendanceResponse> SaveSessionAttendancesAsync(
        int sessionId,
        SaveAttendancesRequest request,
        CancellationToken ct = default)
    {
        Session? session = await _trainingRepository.GetSessionWithRosterAndAttendanceAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        EnsureCoachOwnsSession(session);
        EnforceAttendanceCutoff(session, request.OverrideReason);

        HashSet<int> enrolledIds = session.Class.Enrollments.Select(e => e.MemberId).ToHashSet();
        Dictionary<int, Attendance> existingByMember = session.Attendances.ToDictionary(a => a.MemberId);
        DateTime now = DateTime.UtcNow;

        foreach (AttendanceItemInput item in request.Items)
        {
            string status = item.Status.Trim().ToUpperInvariant();
            if (!AttendanceStatuses.IsValid(status))
            {
                throw new BusinessException("Trạng thái điểm danh chỉ nhận PRESENT, LATE hoặc ABSENT.");
            }

            if (!enrolledIds.Contains(item.MemberId))
            {
                throw new BusinessException($"Học viên mã {item.MemberId} không nằm trong danh sách lớp.");
            }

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

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Saved {Count} attendance records for session {SessionId}", request.Items.Count, sessionId);

        return BuildAttendanceResponse(session);
    }

    public async Task<SessionResultsResponse> GetSessionResultsAsync(int sessionId, CancellationToken ct = default)
    {
        Session? session = await _trainingRepository.GetSessionWithRosterAndResultsAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        EnsureCoachOwnsSession(session);
        return BuildResultsResponse(session);
    }

    public async Task<SessionResultsResponse> SaveSessionResultsAsync(
        int sessionId,
        SaveSessionResultsRequest request,
        CancellationToken ct = default)
    {
        Session? session = await _trainingRepository.GetSessionWithRosterAndResultsAsync(sessionId, ct);
        if (session == null)
        {
            throw new NotFoundException($"Không tìm thấy buổi học với mã {sessionId}.");
        }

        EnsureCoachOwnsSession(session);
        EnforceAttendanceCutoff(session, request.OverrideReason);

        HashSet<int> enrolledIds = session.Class.Enrollments.Select(e => e.MemberId).ToHashSet();
        Dictionary<int, SessionResult> existingByMember = session.SessionResults.ToDictionary(r => r.MemberId);
        DateTime now = DateTime.UtcNow;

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

            string? metricsJson = item.Metrics != null ? JsonSerializer.Serialize(item.Metrics) : null;
            string? note = string.IsNullOrWhiteSpace(item.Notes) ? null : item.Notes.Trim();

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

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Saved {Count} session results for session {SessionId}", request.Items.Count, sessionId);

        return BuildResultsResponse(session);
    }

    public async Task<IReadOnlyList<TrainingPlanDto>> GetTrainingPlansAsync(
        int classId,
        int? memberId,
        CancellationToken ct = default)
    {
        bool isMember = _currentUser.RoleCode == "MEMBER";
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

        string scope = request.Scope.Trim().ToUpperInvariant();
        int? targetMemberId = scope == "MEMBER" ? request.MemberId : null;
        if (targetMemberId.HasValue && !cls.Enrollments.Any(e => e.MemberId == targetMemberId.Value))
        {
            throw new BusinessException($"Học viên mã {targetMemberId.Value} chưa ghi danh vào lớp này.");
        }

        DateOnly effectiveFrom = request.EffectiveDate;
        DateOnly effectiveTo = request.EffectiveTo ?? (cls.EndDate >= effectiveFrom ? cls.EndDate : effectiveFrom);
        if (effectiveTo < effectiveFrom)
        {
            throw new BusinessException("Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.");
        }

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
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Content))
        {
            throw new BusinessException("Tiêu đề và nội dung kế hoạch tập không được để trống.");
        }

        TrainingPlan? plan = await _trainingRepository.GetTrainingPlanWithVersionsAsync(planId, ct);
        if (plan == null)
        {
            throw new NotFoundException($"Không tìm thấy kế hoạch tập với mã {planId}.");
        }

        EnsureCoachOwnsClass(plan.Class);

        int nextVersion = plan.TrainingPlanVersions.Select(v => v.VersionNo).DefaultIfEmpty(0).Max() + 1;
        DateOnly effectiveFrom = request.EffectiveDate;
        DateOnly effectiveTo = request.EffectiveTo ?? (plan.Class.EndDate >= effectiveFrom ? plan.Class.EndDate : effectiveFrom);
        if (effectiveTo < effectiveFrom)
        {
            throw new BusinessException("Ngày kết thúc hiệu lực phải lớn hơn hoặc bằng ngày bắt đầu.");
        }

        var version = new TrainingPlanVersion
        {
            PlanId = plan.Id,
            VersionNo = nextVersion,
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            EffectiveFrom = effectiveFrom,
            EffectiveTo = effectiveTo,
            CreatedBy = _currentUser.UserId,
            CreatedAt = DateTime.UtcNow
        };

        _trainingRepository.AddTrainingPlanVersion(version);
        if (!plan.TrainingPlanVersions.Contains(version))
        {
            plan.TrainingPlanVersions.Add(version);
        }
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Created training plan {PlanId} version v{VersionNo}", plan.Id, nextVersion);

        return TrainingPlanDto.From(plan);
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

        if (_currentUser.RoleCode == "MEMBER" && plan.MemberId.HasValue && plan.MemberId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền xem kế hoạch cá nhân của học viên khác.");
        }

        return plan.TrainingPlanVersions
            .OrderByDescending(v => v.VersionNo)
            .Select(TrainingPlanVersionDto.From)
            .ToList();
    }

    public async Task<PagedResult<ProgressNoteDto>> GetProgressNotesAsync(
        int classId,
        int? memberId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        int? effectiveMember = _currentUser.RoleCode == "MEMBER" ? _currentUser.UserId : memberId;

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
        if (request.MemberId <= 0 || string.IsNullOrWhiteSpace(request.Content))
        {
            throw new BusinessException("Vui lòng chọn học viên và nhập nội dung nhận xét.");
        }

        Class? cls = await _trainingRepository.GetClassForTrainingAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        EnsureCoachOwnsClass(cls);

        var note = new ProgressNote
        {
            ClassId = classId,
            MemberId = request.MemberId,
            CoachId = _currentUser.UserId,
            Content = request.Content.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _trainingRepository.AddProgressNote(note);
        await _unitOfWork.SaveChangesAsync(ct);

        ProgressNote? refreshed = await _trainingRepository.GetProgressNoteForUpdateAsync(note.Id, ct);
        return ProgressNoteDto.From(refreshed ?? note);
    }

    public async Task<ProgressNoteDto> UpdateProgressNoteAsync(
        int id,
        UpdateProgressNoteRequest request,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Content))
        {
            throw new BusinessException("Nội dung nhận xét không được để trống.");
        }

        ProgressNote? note = await _trainingRepository.GetProgressNoteForUpdateAsync(id, ct);
        if (note == null)
        {
            throw new NotFoundException($"Không tìm thấy nhận xét tiến độ với mã {id}.");
        }

        if (_currentUser.RoleCode != "MANAGER" && note.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Chỉ tác giả hoặc Quản lý mới được sửa nhận xét này.");
        }

        note.Content = request.Content.Trim();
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

        if (_currentUser.RoleCode != "MANAGER" && note.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Chỉ tác giả hoặc Quản lý mới được xóa nhận xét này.");
        }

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

        // TODO: hide InjuryNote / HealthNote per injury.view and health.view once dynamic RBAC (UC13) merges.
        return ClassMemberProfileDto.From(enrollment);
    }

    public static bool IsSessionEditable(Session session)
    {
        if (session.AttendanceLockedAt.HasValue)
        {
            return false;
        }

        DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
        DateOnly sessionDateVn = ScheduleTimeHelper.ToVietnamDate(session.StartsAt);
        return todayVn <= sessionDateVn;
    }

    private void EnsureCoachOwnsSession(Session session)
    {
        if (_currentUser.RoleCode != "COACH")
        {
            return;
        }

        bool isAssignedCoach = session.CoachId == _currentUser.UserId
            || session.Class.CoachId == _currentUser.UserId;
        if (!isAssignedCoach)
        {
            throw new ForbiddenException("Bạn chỉ có quyền điểm danh và ghi kết quả cho buổi học mình phụ trách.");
        }
    }

    private void EnsureCoachOwnsClass(Class cls)
    {
        if (_currentUser.RoleCode == "COACH" && cls.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn chỉ có quyền thao tác với lớp học mình phụ trách.");
        }
    }

    private void EnforceAttendanceCutoff(Session session, string? overrideReason)
    {
        if (IsSessionEditable(session))
        {
            return;
        }

        // BR-12: after 23:59 on session day, only MANAGER may override with an explicit reason.
        if (_currentUser.RoleCode != "MANAGER")
        {
            throw new ForbiddenException("Đã quá hạn chốt điểm danh/kết quả (23:59 ngày học). Chỉ Quản lý mới được sửa.");
        }

        if (string.IsNullOrWhiteSpace(overrideReason))
        {
            throw new BusinessException("Đã quá hạn chốt điểm danh/kết quả. Quản lý bắt buộc nhập lý do sửa (overrideReason).");
        }
    }

    private static SessionAttendanceResponse BuildAttendanceResponse(Session session)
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
                    Status = att?.Status,
                    RecordedAt = att?.RecordedAt
                };
            })
            .ToList();

        return new SessionAttendanceResponse
        {
            SessionId = session.Id,
            IsEditable = IsSessionEditable(session),
            Items = items
        };
    }

    private static SessionResultsResponse BuildResultsResponse(Session session)
    {
        Dictionary<int, SessionResult> map = session.SessionResults.ToDictionary(r => r.MemberId);
        List<SessionResultItemDto> items = session.Class.Enrollments
            .OrderBy(e => e.Member?.FullName)
            .Select(e =>
            {
                map.TryGetValue(e.MemberId, out SessionResult? res);
                List<SessionResultMetricDto> metrics = !string.IsNullOrWhiteSpace(res?.Metrics)
                    ? JsonSerializer.Deserialize<List<SessionResultMetricDto>>(res.Metrics) ?? []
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
            IsEditable = IsSessionEditable(session),
            Items = items
        };
    }
}
