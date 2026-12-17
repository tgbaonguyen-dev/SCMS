using System.Globalization;
using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Notifications;
using SCMS.Business.Services.Training.Core;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Training.Extended;

public class TrainingExtendedService : ITrainingExtendedService
{
    // UC49: number of recent sessions sent to AI and max length of each coach note.
    private const int _aiHistorySize = 5;
    private const int _aiNoteMaxLength = 200;

    private readonly ITrainingExtendedRepository _extendedRepository;
    private readonly ITrainingCoreRepository _coreRepository;
    private readonly ITrainingCoreService _coreService;
    private readonly IClassRepository _classRepository;
    private readonly IAiClient _aiClient;
    private readonly GeminiOptions _geminiOptions;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<SaveBodyMeasurementRequest> _bodyValidator;
    private readonly IValidator<SendCoachMessageRequest> _messageValidator;
    private readonly ILogger<TrainingExtendedService> _logger;
    private readonly IPermissionChecker _permissionChecker;
    private readonly INotificationEmailQueue? _emailQueue;

    public TrainingExtendedService(
        ITrainingExtendedRepository extendedRepository,
        ITrainingCoreRepository coreRepository,
        ITrainingCoreService coreService,
        IClassRepository classRepository,
        IAiClient aiClient,
        GeminiOptions geminiOptions,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<SaveBodyMeasurementRequest> bodyValidator,
        IValidator<SendCoachMessageRequest> messageValidator,
        ILogger<TrainingExtendedService> logger,
        IPermissionChecker? permissionChecker = null,
        INotificationEmailQueue? emailQueue = null)
    {
        _extendedRepository = extendedRepository;
        _coreRepository = coreRepository;
        _coreService = coreService;
        _classRepository = classRepository;
        _aiClient = aiClient;
        _geminiOptions = geminiOptions;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _bodyValidator = bodyValidator;
        _messageValidator = messageValidator;
        _logger = logger;
        _emailQueue = emailQueue;
        _permissionChecker = permissionChecker ?? AllowAllPermissionChecker.Instance;
    }

    public async Task<PagedResult<CoachMessageDto>> GetClassMessagesAsync(
        int classId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        int? classCoachId = await _coreRepository.GetClassCoachIdAsync(classId, ct);
        if (classCoachId == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        // UC46/UC47, NFR-1: enrolled member, class coach, substitute coach or MANAGER only.
        await TrainingReadAccess.EnsureCanReadClassAsync(classId, classCoachId.Value, _currentUser, _coreRepository, ct);

        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        // A member only sees class-wide messages and messages addressed to them.
        int? restrictMember = _currentUser.RoleCode == RoleCodes.Member ? _currentUser.UserId : null;

        var (items, totalCount) = await _extendedRepository.GetMessagesPagedAsync(
            classId, restrictMember, safePage, safePageSize, ct);

        return new PagedResult<CoachMessageDto>(
            items.Select(m => CoachMessageDto.From(m, restrictMember)).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<CoachMessageDto> SendClassMessageAsync(
        int classId,
        SendCoachMessageRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_messageValidator, request, ct);

        Class? cls = await _coreRepository.GetClassForTrainingAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        if (_currentUser.RoleCode == RoleCodes.Coach && cls.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn chỉ có quyền gửi tin nhắn cho lớp học mình phụ trách.");
        }

        // D16 (UC46): Class messages & homework are delivered via in-app notifications only (no email fan-out).
        bool sendEmail = false;

        if (cls.Status == ClassStatuses.Cancelled || cls.Status == ClassStatuses.Draft || cls.Status == ClassStatuses.Finished)
        {
            throw new BusinessException("Không thể gửi tin nhắn cho lớp ở trạng thái Nháp, Đã kết thúc hoặc Đã hủy.");
        }

        if (cls.Status == ClassStatuses.Open && request.IsHomework)
        {
            throw new BusinessException("Chỉ có thể giao bài tập về nhà khi lớp đang diễn ra.");
        }

        // UC46 exception 3: the class must have at least one paid (ENROLLED) member.
        if (cls.Enrollments.Count == 0)
        {
            throw new BusinessException("Lớp chưa có học viên để gửi.");
        }

        string scope = request.RecipientScope.Trim().ToUpperInvariant();
        bool isClassWide = scope == "CLASS";
        List<int> recipientIds;

        if (isClassWide)
        {
            recipientIds = cls.Enrollments.Select(e => e.MemberId).Distinct().ToList();
        }
        else
        {
            // Scope MEMBER (UC46): personal message targets exactly one enrolled member.
            HashSet<int> enrolledIds = cls.Enrollments.Select(e => e.MemberId).ToHashSet();
            List<int> requestedIds = request.MemberIds!.Distinct().ToList();
            if (requestedIds.Count != 1)
            {
                throw new BusinessException("Gửi tin cá nhân chỉ được chọn đúng một học viên.");
            }
            List<int> invalidIds = requestedIds.Where(id => !enrolledIds.Contains(id)).ToList();
            if (invalidIds.Count > 0)
            {
                throw new BusinessException(
                    $"Một số học viên không thuộc danh sách lớp này: {string.Join(", ", invalidIds)}.");
            }

            recipientIds = requestedIds;
        }

        DateTime now = DateTime.UtcNow;
        var message = new CoachMessage
        {
            ClassId = classId,
            CoachId = _currentUser.UserId,
            IsClassWide = isClassWide,
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            IsHomework = request.IsHomework,
            DueDate = request.IsHomework ? request.DueDate : null,
            SendEmail = sendEmail,
            SentAt = now
        };

        foreach (int memberId in recipientIds)
        {
            message.CoachMessageRecipients.Add(new CoachMessageRecipient
            {
                MemberId = memberId
            });
        }

        _extendedRepository.AddMessage(message);
        var notifications = recipientIds.Select(uid => new Notification
        {
            UserId = uid,
            EventType = request.IsHomework ? "COACH_HOMEWORK" : "COACH_MESSAGE",
            Title = request.IsHomework ? $"[Bài tập] {message.Title}" : message.Title,
            Content = message.Content,
            Link = $"/member/my-classes/{classId}",
            CreatedAt = now
        }).ToList();
        _extendedRepository.AddNotifications(notifications);
        await _unitOfWork.ExecuteInTransactionAsync(async token =>
        {
            await _unitOfWork.SaveChangesAsync(token);
        }, ct);

        _logger.LogInformation("Coach {CoachId} sent message {MessageId} to {Count} members in class {ClassId}",
            _currentUser.UserId, message.Id, recipientIds.Count, classId);

        CoachMessage? detail = await _extendedRepository.GetMessageDetailAsync(message.Id, ct);
        return CoachMessageDto.From(detail ?? message);
    }

    public async Task MarkMessageReadAsync(int messageId, CancellationToken ct = default)
    {
        CoachMessageRecipient? receipt = await _extendedRepository.GetMessageRecipientAsync(
            messageId, _currentUser.UserId, ct);

        if (receipt == null)
        {
            throw new NotFoundException($"Không tìm thấy tin nhắn mã {messageId} gửi cho bạn.");
        }

        if (receipt.SeenAt == null)
        {
            receipt.SeenAt = DateTime.UtcNow;
            await _unitOfWork.SaveChangesAsync(ct);
        }
    }

    public async Task<MemberClassTrainingSummaryDto> GetMyClassTrainingSummaryAsync(
        int classId,
        CancellationToken ct = default)
    {
        int memberId = _currentUser.UserId;
        // Plans are loaded first: GetTrainingPlansAsync enforces the UC47 rule (member must be ENROLLED, else 403).
        IReadOnlyList<TrainingPlanDto> plans = await _coreService.GetTrainingPlansAsync(classId, memberId, ct);
        IReadOnlyList<Attendance> attendances = await _extendedRepository.GetMemberClassAttendancesAsync(classId, memberId, ct);
        IReadOnlyList<SessionResult> results = await _extendedRepository.GetMemberClassResultsAsync(classId, memberId, ct);
        PagedResult<ProgressNoteDto> notes = await _coreService.GetProgressNotesAsync(classId, memberId, 1, 50, ct);
        PagedResult<CoachMessageDto> messages = await GetClassMessagesAsync(classId, 1, 50, ct);
        ClassReview? myReview = await _extendedRepository.GetMemberClassReviewAsync(classId, memberId, ct);

        Class? courseClass = await _extendedRepository.GetClassForReviewAsync(classId, ct);
        DateTime? reviewDeadline = null;
        if (courseClass?.Status == ClassStatuses.Finished)
        {
            int days = await _classRepository.GetSettingIntAsync("training.review_window_days", 14, ct);
            reviewDeadline = ScheduleTimeHelper.ReviewDeadline(courseClass, days);
        }

        return new MemberClassTrainingSummaryDto
        {
            Syllabus = courseClass?.Course?.Syllabus,
            ClassStatus = courseClass?.Status,
            ReviewDeadline = reviewDeadline,
            ClassId = classId,
            Attendances = attendances.Select(a => new MemberSessionAttendanceSummaryDto
            {
                SessionId = a.SessionId,
                SeqNo = a.Session.SeqNo,
                StartsAt = a.Session.StartsAt,
                Status = a.Status
            }).ToList(),
            Results = results.Select(r => new MemberSessionResultSummaryDto
            {
                SessionId = r.SessionId,
                SeqNo = r.Session.SeqNo,
                StartsAt = r.Session.StartsAt,
                CompletionLevel = r.CompletionLevel,
                Notes = r.Note,
                Metrics = !string.IsNullOrWhiteSpace(r.Metrics)
                    ? JsonSerializer.Deserialize<List<SessionResultMetricDto>>(r.Metrics, ScmsJsonOptions.Default) ?? []
                    : []
            }).ToList(),
            TrainingPlans = plans,
            ProgressNotes = notes.Items,
            Messages = messages.Items,
            MyReview = myReview == null ? null : ClassReviewDto.From(myReview)
        };
    }

    public async Task<ClassReviewDto> CreateReviewAsync(
        int classId,
        CreateClassReviewRequest request,
        CancellationToken ct = default)
    {
        if (request.ClassRating < 1 || request.ClassRating > 5 || request.CoachRating < 1 || request.CoachRating > 5)
        {
            throw new BusinessException("Điểm đánh giá lớp và HLV phải từ 1 đến 5 sao.");
        }

        if (request.Comment != null && request.Comment.Trim().Length > 2000)
        {
            throw new BusinessException("Nhận xét đánh giá không được vượt quá 2.000 ký tự.");
        }

        Class? cls = await _extendedRepository.GetClassForReviewAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        if (cls.Status != ClassStatuses.Finished)
        {
            throw new BusinessException("Chỉ được đánh giá sau khi lớp đã kết thúc (FINISHED).");
        }

        int memberId = _currentUser.UserId;
        if (!cls.Enrollments.Any(e => e.MemberId == memberId))
        {
            throw new ForbiddenException("Chỉ học viên đã ghi danh lớp này mới được đánh giá.");
        }

        int reviewWindowDays = await _classRepository.GetSettingIntAsync("training.review_window_days", 14, ct);
        if (DateTime.UtcNow > ScheduleTimeHelper.ReviewDeadline(cls, reviewWindowDays))
        {
            throw new BusinessException($"Đã quá thời hạn {reviewWindowDays} ngày đánh giá sau khi lớp kết thúc.");
        }

        if (await _extendedRepository.HasMemberReviewedClassAsync(classId, memberId, ct))
        {
            throw new ConflictException("Bạn đã đánh giá lớp học này rồi.");
        }

        var review = new ClassReview
        {
            ClassId = classId,
            MemberId = memberId,
            CoachId = cls.CoachId,
            ClassRating = request.ClassRating,
            CoachRating = request.CoachRating,
            Comment = string.IsNullOrWhiteSpace(request.Comment) ? null : request.Comment.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        _extendedRepository.AddReview(review);
        await _unitOfWork.SaveChangesAsync(ct);

        ClassReview? detail = await _extendedRepository.GetReviewDetailAsync(review.Id, ct);
        return ClassReviewDto.From(detail ?? review);
    }

    public async Task<ReviewPageDto> GetReviewsAsync(
        int? classId,
        int? coachId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        var reviews = await _extendedRepository.GetReviewsPagedAsync(
            classId, coachId, safePage, safePageSize, ct);

        return new ReviewPageDto(reviews.Items.Select(ClassReviewDto.From).ToList(), safePage, safePageSize, reviews.TotalCount)
        {
            AverageClassRating = reviews.AverageClassRating,
            AverageCoachRating = reviews.AverageCoachRating
        };
    }

    public Task<CoachReviewSummaryDto> GetMyCoachReviewSummaryAsync(int? classId, CancellationToken ct = default)
        => BuildCoachReviewSummaryAsync(_currentUser.UserId, classId, ct);

    public Task<CoachReviewSummaryDto> GetCoachReviewSummaryAsync(int coachId, CancellationToken ct = default)
    {
        if (_currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException("Chỉ Quản lý được xem tổng hợp đánh giá của huấn luyện viên khác.");
        }

        return BuildCoachReviewSummaryAsync(coachId, null, ct);
    }

    private async Task<CoachReviewSummaryDto> BuildCoachReviewSummaryAsync(int coachId, int? classId, CancellationToken ct)
    {
        IReadOnlyList<ClassReview> reviews = await _extendedRepository.GetCoachReviewsAsync(coachId, classId, ct);

        int minReviews = await _classRepository.GetSettingIntAsync("training.coach_rating_min_reviews", 3, ct);
        if (reviews.Count == 0)
        {
            return new CoachReviewSummaryDto
            {
                ReviewCount = 0,
                MinReviewsRequired = minReviews,
                MeetsMinReviews = false
            };
        }

        bool meetsMinReviews = reviews.Count >= minReviews;
        List<string> comments = meetsMinReviews
            ? reviews
                .Where(r => !string.IsNullOrWhiteSpace(r.Comment))
                .Select(r => r.Comment!)
                .OrderBy(_ => Random.Shared.Next())
                .ToList()
            : [];

        // UC48: strictly anonymous — NEVER return member ID, name, chronological order, or averages below minReviews.
        return new CoachReviewSummaryDto
        {
            ReviewCount = reviews.Count,
            MinReviewsRequired = minReviews,
            MeetsMinReviews = meetsMinReviews,
            AvgClassRating = meetsMinReviews ? Math.Round(reviews.Average(r => r.ClassRating), 1) : null,
            AvgCoachRating = meetsMinReviews ? Math.Round(reviews.Average(r => r.CoachRating), 1) : null,
            AnonymousComments = comments
        };
    }

    public async Task<IReadOnlyList<BodyMeasurementDto>> GetBodyMeasurementsAsync(
        int memberId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default)
    {
        await EnsureCanAccessBodyMeasurementsAsync(memberId, isWrite: false, ct);

        IReadOnlyList<BodyMeasurement> items = await _extendedRepository.GetBodyMeasurementsAsync(
            memberId, fromDate, toDate, ct);

        DateTime now = DateTime.UtcNow;
        return items.Select(b => BodyMeasurementDto.From(b, _currentUser.UserId, now)).ToList();
    }

    public async Task<BodyMeasurementDto> CreateBodyMeasurementAsync(
        int memberId,
        SaveBodyMeasurementRequest request,
        CancellationToken ct = default)
    {
        await EnsureCanAccessBodyMeasurementsAsync(memberId, isWrite: true, ct);
        await ValidationHelper.ValidateAndThrowAsync(_bodyValidator, request, ct);

        DateTime now = DateTime.UtcNow;
        var entity = new BodyMeasurement
        {
            MemberId = memberId,
            RecordedBy = _currentUser.UserId,
            CreatedAt = now
        };
        ApplyBodyMetrics(entity, request);

        _extendedRepository.AddBodyMeasurement(entity);
        await _unitOfWork.SaveChangesAsync(ct);

        return BodyMeasurementDto.From(entity, _currentUser.UserId, now);
    }

    public async Task<BodyMeasurementDto> UpdateBodyMeasurementAsync(
        int id,
        SaveBodyMeasurementRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_bodyValidator, request, ct);

        BodyMeasurement? entity = await _extendedRepository.GetBodyMeasurementForUpdateAsync(id, ct);
        if (entity == null)
        {
            throw new NotFoundException($"Không tìm thấy bản ghi chỉ số cơ thể với mã {id}.");
        }

        DateTime now = DateTime.UtcNow;
        EnforceBodyMeasurementEditWindow(entity, now);

        ApplyBodyMetrics(entity, request);
        entity.UpdatedAt = now;

        await _unitOfWork.SaveChangesAsync(ct);

        return BodyMeasurementDto.From(entity, _currentUser.UserId, now);
    }

    public async Task DeleteBodyMeasurementAsync(int id, CancellationToken ct = default)
    {
        BodyMeasurement? entity = await _extendedRepository.GetBodyMeasurementForUpdateAsync(id, ct);
        if (entity == null)
        {
            throw new NotFoundException($"Không tìm thấy bản ghi chỉ số cơ thể với mã {id}.");
        }

        DateTime now = DateTime.UtcNow;
        EnforceBodyMeasurementEditWindow(entity, now);

        entity.DeletedAt = now;
        await _unitOfWork.SaveChangesAsync(ct);
    }

    public async Task<AiQuotaDto> GetAiQuotaAsync(CancellationToken ct = default)
    {
        int limit = await _classRepository.GetSettingIntAsync("ai.daily_limit_per_coach", 20, ct);
        DateTime todayStartUtc = ScheduleTimeHelper.VietnamDayStartUtc(ScheduleTimeHelper.TodayVietnam());
        int used = await _extendedRepository.CountCoachAiRequestsSinceAsync(_currentUser.UserId, todayStartUtc, ct);

        return new AiQuotaDto
        {
            UsedToday = used,
            DailyLimit = limit,
            Remaining = Math.Max(0, limit - used)
        };
    }

    public async Task<AiRecommendationDto> CreateAiRecommendationAsync(
        CreateAiRecommendationRequest request,
        CancellationToken ct = default)
    {
        // Manager AI kill-switch (G17 setting: ai.enabled).
        string? aiEnabledRaw = await _classRepository.GetSettingStringAsync("ai.enabled", ct);
        if (string.Equals(aiEnabledRaw, "false", StringComparison.OrdinalIgnoreCase))
        {
            throw new BusinessException("Chức năng gợi ý AI hiện đang bị tạm tắt bởi Quản lý trung tâm.");
        }

        // UC49 data table: optional extra prompt is capped at 500 characters.
        if (!string.IsNullOrWhiteSpace(request.ExtraPrompt) && request.ExtraPrompt.Trim().Length > 500)
        {
            throw new BusinessException("Yêu cầu thêm không được vượt quá 500 ký tự.");
        }

        int exerciseCount = request.ExerciseCount ?? 5;
        if (exerciseCount < 3 || exerciseCount > 10)
        {
            throw new BusinessException("Số bài tập gợi ý phải từ 3 đến 10.");
        }

        AiQuotaDto quota = await GetAiQuotaAsync(ct);
        if (quota.Remaining <= 0)
        {
            throw new RateLimitException($"Đã hết hạn mức {quota.DailyLimit} lượt gợi ý AI trong ngày. Bạn có thể dùng lại sau 00:00.");
        }

        // Global daily AI cap across all coaches (G17 setting: ai.daily_limit_global, fallback GeminiOptions).
        int globalLimit = await ResolveGlobalDailyLimitAsync(ct);
        if (globalLimit > 0)
        {
            DateTime todayStartUtc = ScheduleTimeHelper.VietnamDayStartUtc(ScheduleTimeHelper.TodayVietnam());
            int totalToday = await _extendedRepository.CountAllAiRequestsSinceAsync(todayStartUtc, ct);
            if (totalToday >= globalLimit)
            {
                throw new RateLimitException(
                    $"Hệ thống đã chạm trần {globalLimit} lượt AI trong ngày để bảo vệ hạn mức API key. Vui lòng thử lại vào ngày mai.");
            }
        }

        Class? cls = await _extendedRepository.GetClassForAiAsync(request.ClassId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {request.ClassId}.");
        }

        if (cls.Status != ClassStatuses.Open && cls.Status != ClassStatuses.Ongoing)
        {
            throw new BusinessException("Chỉ có thể tạo gợi ý AI cho lớp đang mở đăng ký (OPEN) hoặc đang học (ONGOING).");
        }

        if (_currentUser.RoleCode == RoleCodes.Coach && cls.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn chỉ có quyền tạo gợi ý AI cho lớp học mình phụ trách.");
        }

        string scope = request.Scope.Trim().ToUpperInvariant();
        string? trainingGoal = null;
        int? targetMemberId = null;
        int skippedUnconsentedCount = 0;
        var recentSessions = new List<AiSessionHistoryItem>();
        AiClassTrainingSummary? classSummary = null;
        AiBodyMetrics? bodyMetrics = null;

        if (scope == "MEMBER")
        {
            if (!request.MemberId.HasValue)
            {
                throw new BusinessException("Phạm vi MEMBER bắt buộc chọn học viên.");
            }

            Enrollment? enrollment = cls.Enrollments.FirstOrDefault(e => e.MemberId == request.MemberId.Value);
            if (enrollment == null)
            {
                throw new BusinessException("Học viên không thuộc lớp này.");
            }

            // FR-1.6: AI recommendations for an individual member require explicit aiConsent = true.
            if (enrollment.Member?.MemberProfile?.AiConsent != true)
            {
                throw new BusinessException("Không thể gợi ý vì học viên chưa đồng ý dùng dữ liệu cho AI (aiConsent).");
            }

            targetMemberId = enrollment.MemberId;
            trainingGoal = enrollment.Member.MemberProfile.TrainingGoal;

            // UC49 rule: recent training history of this member in this class (last 5 attendances and results).
            IReadOnlyList<Attendance> attendances = await _extendedRepository.GetMemberClassAttendancesAsync(cls.Id, enrollment.MemberId, ct);
            IReadOnlyList<SessionResult> results = await _extendedRepository.GetMemberClassResultsAsync(cls.Id, enrollment.MemberId, ct);
            recentSessions = BuildMemberHistory(attendances, results, _aiHistorySize);

            // UC50 rule: latest body measurement (no vitals) is shared only because aiConsent is true.
            BodyMeasurement? latest = await _extendedRepository.GetLatestBodyMeasurementAsync(enrollment.MemberId, ct);
            bodyMetrics = BuildBodyMetrics(latest);
        }
        else if (scope == "CLASS")
        {
            if (cls.Enrollments.Count == 0)
            {
                throw new BusinessException("Lớp chưa có học viên nào đăng ký, không thể tạo gợi ý AI.");
            }

            // UC49: only data of members who gave aiConsent is used for the class context.
            var consentedIds = new HashSet<int>();
            foreach (Enrollment enrollment in cls.Enrollments)
            {
                if (enrollment.Member?.MemberProfile?.AiConsent == true)
                {
                    consentedIds.Add(enrollment.MemberId);
                }
            }

            // UC49 exception 2: nobody in the class consented, so no recommendation is created and no quota is used.
            if (consentedIds.Count == 0)
            {
                throw new BusinessException("Không thể gợi ý vì học viên chưa đồng ý dùng dữ liệu cho AI.");
            }

            // UC49 alt 1: report how many enrolled members were skipped due to aiConsent = false.
            skippedUnconsentedCount = cls.Enrollments.Count - consentedIds.Count;

            IReadOnlyList<Session> recentHeld = await _extendedRepository.GetRecentHeldSessionsAsync(
                cls.Id, DateTime.UtcNow, _aiHistorySize, ct);
            classSummary = BuildClassSummary(recentHeld, consentedIds);
        }
        else
        {
            throw new BusinessException("Phạm vi gợi ý AI chỉ nhận CLASS hoặc MEMBER.");
        }

        // Collect sensitive tokens from class members for NFR-4 free-text PII scrubbing.
        var sensitiveTokens = new List<string?>();
        foreach (Enrollment enrollment in cls.Enrollments)
        {
            if (enrollment.Member != null)
            {
                sensitiveTokens.Add(enrollment.Member.FullName);
                sensitiveTokens.Add(enrollment.Member.Email);
                sensitiveTokens.Add(enrollment.Member.Phone);
                sensitiveTokens.Add(enrollment.Member.MemberProfile?.MemberCode);
            }
        }

        string? scrubbedGoal = AiPiiScrubber.Scrub(trainingGoal, sensitiveTokens);
        string? scrubbedExtraPrompt = AiPiiScrubber.Scrub(request.ExtraPrompt, sensitiveTokens);
        List<AiSessionHistoryItem> scrubbedSessions = recentSessions
            .Select(s => new AiSessionHistoryItem
            {
                SeqNo = s.SeqNo,
                AttendanceStatus = s.AttendanceStatus,
                CompletionLevel = s.CompletionLevel,
                Note = AiPiiScrubber.Scrub(s.Note, sensitiveTokens)
            })
            .ToList();

        string sportName = cls.Course.Sport?.Name ?? "Thể thao";
        string targetLevel = NormalizeLevel(request.TargetLevel, cls.Course.Level ?? CourseLevels.Basic);
        string ageGroup = ResolveAgeGroup(request.AgeGroup, cls.Enrollments, targetMemberId);
        string timeSlot = ResolveTimeSlot(request.TimeSlot, cls.StartTime);
        string sessionFocus = NormalizeSessionFocus(request.SessionFocus);
        List<string> recentExerciseNames = await GetRecentExerciseNamesAsync(cls.Id, ct);

        // Anonymized snapshot — strictly zero PII, zero PAR-Q+, zero vitals (FR-5.7 / NFR-4).
        var anonymizedContext = new
        {
            sport = sportName,
            level = targetLevel,
            ageGroup,
            timeSlot,
            sessionFocus,
            exerciseCount,
            standardSessions = cls.Course.StandardSessions,
            learningOutcomes = cls.Course.LearningOutcome,
            syllabus = cls.Course.Syllabus,
            scope,
            trainingGoal = scrubbedGoal,
            recentSessions = scrubbedSessions,
            classSummary,
            bodyMetrics,
            skippedUnconsentedCount
        };

        var aiRequest = new AiExerciseRequest
        {
            SportName = sportName,
            Level = targetLevel,
            AgeGroup = ageGroup,
            TimeSlot = timeSlot,
            SessionFocus = sessionFocus,
            ExerciseCount = exerciseCount,
            CourseSyllabus = cls.Course.Syllabus,
            LearningOutcomes = cls.Course.LearningOutcome,
            TrainingGoal = scrubbedGoal,
            ExtraPrompt = scrubbedExtraPrompt,
            RecentExerciseNames = recentExerciseNames,
            RecentSessions = scrubbedSessions,
            ClassSummary = classSummary,
            LatestBodyMetrics = bodyMetrics
        };

        DateTime startedAt = DateTime.UtcNow;
        var rec = new AiRecommendation
        {
            CoachId = _currentUser.UserId,
            ClassId = cls.Id,
            MemberId = targetMemberId,
            RequestNote = string.IsNullOrWhiteSpace(request.ExtraPrompt) ? null : request.ExtraPrompt.Trim(),
            ContextSnapshot = JsonSerializer.Serialize(anonymizedContext, ScmsJsonOptions.Default),
            Status = AiStatuses.Processing,
            CountsTowardLimit = true,
            CreatedAt = startedAt
        };

        // Atomically re-check both per-coach and global daily quotas and reserve a PROCESSING slot before calling Gemini.
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"ai:quota:{_currentUser.UserId}", innerCt);
            await _unitOfWork.AcquireAdvisoryLockAsync("ai:quota:global", innerCt);

            AiQuotaDto freshQuota = await GetAiQuotaAsync(innerCt);
            if (freshQuota.Remaining <= 0)
            {
                throw new RateLimitException($"Đã hết hạn mức {freshQuota.DailyLimit} lượt gợi ý AI trong ngày. Bạn có thể dùng lại sau 00:00.");
            }

            if (globalLimit > 0)
            {
                DateTime todayStartUtc = ScheduleTimeHelper.VietnamDayStartUtc(ScheduleTimeHelper.TodayVietnam());
                int totalToday = await _extendedRepository.CountAllAiRequestsSinceAsync(todayStartUtc, innerCt);
                if (totalToday >= globalLimit)
                {
                    throw new RateLimitException(
                        $"Hệ thống đã chạm trần {globalLimit} lượt AI trong ngày để bảo vệ hạn mức API key. Vui lòng thử lại vào ngày mai.");
                }
            }

            _extendedRepository.AddAiRecommendation(rec);
            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        IReadOnlyList<AiExerciseSuggestion> suggestions;
        try
        {
            suggestions = await _aiClient.GenerateExercisesAsync(aiRequest, ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            rec.Status = AiStatuses.Failed;
            rec.CountsTowardLimit = false;
            rec.ErrorMessage = "Yêu cầu bị hủy bởi người dùng.";
            rec.CompletedAt = DateTime.UtcNow;
            await _unitOfWork.SaveChangesAsync(CancellationToken.None);
            throw;
        }
        catch (Exception ex)
        {
            // UC49 Exception 3: failed AI call is marked FAILED and does NOT count toward daily quota.
            rec.Status = AiStatuses.Failed;
            rec.CountsTowardLimit = false;
            rec.ErrorMessage = ex is RateLimitException || ex is ServiceUnavailableException
                ? ex.Message
                : "Không thể tạo gợi ý AI lúc này.";
            rec.CompletedAt = DateTime.UtcNow;
            _classRepository.AddNotifications(
            [
                new Notification
                {
                    UserId = _currentUser.UserId,
                    EventType = "AI_RECOMMENDATION_FAILED",
                    Title = "Gợi ý bài tập không thành công",
                    Content = $"Yêu cầu gợi ý bài tập AI cho lớp {cls.Name} không thành công. Lượt này không bị trừ vào hạn mức ngày.",
                    Link = "/coach/ai-recommendations",
                    CreatedAt = DateTime.UtcNow
                }
            ]);
            await _unitOfWork.SaveChangesAsync(CancellationToken.None);

            _logger.LogError(ex, "AI recommendation failed for class {ClassId}", cls.Id);

            if (ex is RateLimitException || ex is ServiceUnavailableException)
            {
                throw;
            }

            throw new ServiceUnavailableException("Không thể tạo gợi ý AI lúc này. Lượt này không bị trừ vào hạn mức ngày, vui lòng thử lại sau.");
        }

        rec.Status = AiStatuses.Done;
        rec.Result = JsonSerializer.Serialize(suggestions, ScmsJsonOptions.Default);
        rec.CountsTowardLimit = true;
        rec.CompletedAt = DateTime.UtcNow;

        _classRepository.AddNotifications(
        [
            new Notification
            {
                UserId = _currentUser.UserId,
                EventType = "AI_RECOMMENDATION_DONE",
                Title = "Gợi ý bài tập đã xong",
                Content = $"Đã tạo {suggestions.Count} gợi ý bài tập cho lớp {cls.Name}.",
                Link = "/coach/ai-recommendations",
                CreatedAt = DateTime.UtcNow
            }
        ]);

        // Manager visibility: PII-free audit log for AI usage.
        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "AI_RECOMMENDATION_CREATED",
            EntityType = "AI_RECOMMENDATION",
            EntityId = rec.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(cls.Name),
            NewValues = JsonSerializer.Serialize(new
            {
                classId = cls.Id,
                scope,
                targetLevel,
                ageGroup,
                timeSlot,
                sessionFocus,
                exerciseCount = suggestions.Count
            }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Generated AI recommendation {RecId} for class {ClassId}", rec.Id, cls.Id);

        return AiRecommendationDto.From(rec);
    }

    public async Task<PagedResult<AiRecommendationDto>> GetAiRecommendationsAsync(
        int? classId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        int? coachFilter = _currentUser.RoleCode == RoleCodes.Manager ? null : _currentUser.UserId;
        var (items, totalCount) = await _extendedRepository.GetAiRecommendationsPagedAsync(
            coachFilter, classId, safePage, safePageSize, ct);

        return new PagedResult<AiRecommendationDto>(
            items.Select(AiRecommendationDto.From).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<AiRecommendationDto> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default)
    {
        AiRecommendation? rec = await _extendedRepository.GetAiRecommendationByIdAsync(id, ct);
        if (rec == null)
        {
            throw new NotFoundException($"Không tìm thấy gợi ý AI với mã {id}.");
        }

        if (_currentUser.RoleCode != RoleCodes.Manager && rec.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền xem gợi ý AI của HLV khác.");
        }

        return AiRecommendationDto.From(rec);
    }

    public async Task<TrainingPlanDto> ApplyAiRecommendationAsync(
        int id,
        ApplyAiRecommendationRequest request,
        CancellationToken ct = default)
    {
        var applyValidator = new ApplyAiRecommendationRequestValidator();
        await ValidationHelper.ValidateAndThrowAsync(applyValidator, request, ct);

        if (_currentUser.RoleCode != RoleCodes.Coach)
        {
            throw new ForbiddenException("Chỉ huấn luyện viên mới được áp dụng gợi ý AI vào kế hoạch tập.");
        }

        AiRecommendation? recommendation = await _extendedRepository.GetAiRecommendationForUpdateAsync(id, ct);
        if (recommendation == null)
        {
            throw new NotFoundException($"Không tìm thấy gợi ý AI với mã {id}.");
        }

        if (recommendation.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền áp dụng gợi ý AI của HLV khác.");
        }

        if (recommendation.Status != AiStatuses.Done)
        {
            throw new BusinessException("Chỉ có thể áp dụng gợi ý AI đã hoàn tất.");
        }

        string formattedContent = FormatSelectedExercises(request.SelectedExercises);

        TrainingPlanDto savedPlan;
        if (request.TargetPlanId.HasValue)
        {
            TrainingPlan? targetPlan = await _extendedRepository.GetTrainingPlanByIdAsync(request.TargetPlanId.Value, ct);
            if (targetPlan == null)
            {
                throw new NotFoundException($"Không tìm thấy kế hoạch tập với mã {request.TargetPlanId.Value}.");
            }

            if (targetPlan.ClassId != recommendation.ClassId)
            {
                throw new BusinessException("Kế hoạch tập đích không thuộc cùng lớp học với gợi ý AI này.");
            }

            if (targetPlan.MemberId != recommendation.MemberId)
            {
                throw new BusinessException("Kế hoạch tập đích không khớp phạm vi lớp/học viên của gợi ý AI này.");
            }

            savedPlan = await _coreService.UpdateTrainingPlanAsync(
                request.TargetPlanId.Value,
                new UpdateTrainingPlanRequest
                {
                    Title = request.Title,
                    Content = formattedContent,
                    EffectiveDate = request.EffectiveDate,
                    EffectiveTo = request.EffectiveTo
                },
                ct);
        }
        else
        {
            string scope = recommendation.MemberId.HasValue ? "MEMBER" : "CLASS";
            savedPlan = await _coreService.CreateTrainingPlanAsync(
                recommendation.ClassId,
                new CreateTrainingPlanRequest
                {
                    Scope = scope,
                    MemberId = recommendation.MemberId,
                    Title = request.Title,
                    Content = formattedContent,
                    EffectiveDate = request.EffectiveDate,
                    EffectiveTo = request.EffectiveTo
                },
                ct);
        }

        // Record which plan this AI recommendation was applied to for coach history visibility.
        recommendation.AppliedPlanId = savedPlan.Id;
        recommendation.AppliedAt = DateTime.UtcNow;
        _classRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "AI_RECOMMENDATION_APPLIED",
            EntityType = "AI_RECOMMENDATION",
            EntityId = recommendation.Id.ToString(CultureInfo.InvariantCulture),
            NewValues = JsonSerializer.Serialize(new
            {
                classId = recommendation.ClassId,
                planId = savedPlan.Id
            }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        return savedPlan;
    }

    private static string FormatSelectedExercises(IReadOnlyList<AiExerciseSuggestion> selectedExercises)
    {
        var lines = new List<string>(selectedExercises.Count);
        for (int index = 0; index < selectedExercises.Count; index++)
        {
            AiExerciseSuggestion exercise = selectedExercises[index];
            string name = exercise.Name.Trim();
            string setsReps = exercise.SetsReps?.Trim() ?? string.Empty;
            string notes = exercise.Notes?.Trim() ?? string.Empty;
            lines.Add($"{index + 1}. {name} ({setsReps}) — {notes}");
        }

        return string.Join("\n", lines);
    }

    /// <summary>
    /// Merges the last attendances and the last results of a member (each up to "take" items)
    /// into one anonymized list ordered by session number. Notes are truncated.
    /// </summary>
    public static List<AiSessionHistoryItem> BuildMemberHistory(
        IReadOnlyList<Attendance> attendances,
        IReadOnlyList<SessionResult> results,
        int take)
    {
        var bySession = new Dictionary<int, AiSessionHistoryItem>();

        List<Attendance> lastAttendances = attendances
            .OrderByDescending(a => a.Session.SeqNo)
            .Take(take)
            .ToList();
        foreach (Attendance attendance in lastAttendances)
        {
            AiSessionHistoryItem item = GetOrAddHistoryItem(bySession, attendance.SessionId, attendance.Session.SeqNo);
            item.AttendanceStatus = attendance.Status;
        }

        List<SessionResult> lastResults = results
            .OrderByDescending(r => r.Session.SeqNo)
            .Take(take)
            .ToList();
        foreach (SessionResult result in lastResults)
        {
            AiSessionHistoryItem item = GetOrAddHistoryItem(bySession, result.SessionId, result.Session.SeqNo);
            item.CompletionLevel = result.CompletionLevel;
            item.Note = TruncateForAi(result.Note, _aiNoteMaxLength);
        }

        return bySession.Values.OrderBy(i => i.SeqNo).ToList();
    }

    /// <summary>
    /// Aggregates attendance rate and average completion level of the given sessions,
    /// counting only members who gave aiConsent.
    /// </summary>
    public static AiClassTrainingSummary BuildClassSummary(IReadOnlyList<Session> sessions, HashSet<int> consentedMemberIds)
    {
        int recordedAttendances = 0;
        int attendedCount = 0;
        int resultCount = 0;
        int completionSum = 0;

        foreach (Session session in sessions)
        {
            foreach (Attendance attendance in session.Attendances)
            {
                if (!consentedMemberIds.Contains(attendance.MemberId))
                {
                    continue;
                }

                recordedAttendances++;
                if (attendance.Status == AttendanceStatuses.Present || attendance.Status == AttendanceStatuses.Late)
                {
                    attendedCount++;
                }
            }

            foreach (SessionResult result in session.SessionResults)
            {
                if (!consentedMemberIds.Contains(result.MemberId))
                {
                    continue;
                }

                resultCount++;
                completionSum += result.CompletionLevel;
            }
        }

        var summary = new AiClassTrainingSummary { SessionsConsidered = sessions.Count };
        if (recordedAttendances > 0)
        {
            summary.AttendanceRatePercent = Math.Round(attendedCount * 100m / recordedAttendances, 1);
        }

        if (resultCount > 0)
        {
            summary.AverageCompletionLevel = Math.Round((decimal)completionSum / resultCount, 1);
        }

        return summary;
    }

    /// <summary>Copies only the body metrics allowed for AI (no heart rate, no blood pressure).</summary>
    public static AiBodyMetrics? BuildBodyMetrics(BodyMeasurement? measurement)
    {
        if (measurement == null)
        {
            return null;
        }

        return new AiBodyMetrics
        {
            WeightKg = measurement.WeightKg,
            HeightCm = measurement.HeightCm,
            Bmi = measurement.Bmi,
            BodyFatPct = measurement.BodyFatPct,
            SkeletalMuscleKg = measurement.SkeletalMuscleKg,
            WaistCm = measurement.WaistCm
        };
    }

    private static AiSessionHistoryItem GetOrAddHistoryItem(
        Dictionary<int, AiSessionHistoryItem> bySession,
        int sessionId,
        short seqNo)
    {
        if (!bySession.TryGetValue(sessionId, out AiSessionHistoryItem? item))
        {
            item = new AiSessionHistoryItem { SeqNo = seqNo };
            bySession[sessionId] = item;
        }

        return item;
    }

    private static string? TruncateForAi(string? text, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        string trimmed = text.Trim();
        return trimmed.Length <= maxLength ? trimmed : trimmed.Substring(0, maxLength) + "...";
    }

    public static (decimal? Bmi, decimal? WaistHipRatio) CalculateDerivedMetrics(
        decimal? weightKg,
        decimal? heightCm,
        decimal? waistCm,
        decimal? hipCm)
    {
        decimal? bmi = null;
        if (weightKg.HasValue && heightCm.HasValue && heightCm.Value > 0m)
        {
            decimal heightM = heightCm.Value / 100m;
            bmi = Math.Round(weightKg.Value / (heightM * heightM), 1);
        }

        decimal? whr = null;
        if (waistCm.HasValue && hipCm.HasValue && hipCm.Value > 0m)
        {
            whr = Math.Round(waistCm.Value / hipCm.Value, 2);
        }

        return (bmi, whr);
    }

    private static void ApplyBodyMetrics(BodyMeasurement entity, SaveBodyMeasurementRequest r)
    {
        var (bmi, whr) = CalculateDerivedMetrics(r.WeightKg, r.HeightCm, r.WaistCm, r.HipCm);

        entity.MeasuredOn = r.MeasuredOn;
        entity.Method = string.IsNullOrWhiteSpace(r.Method) ? null : r.Method.Trim().ToUpperInvariant();
        entity.WeightKg = r.WeightKg;
        entity.HeightCm = r.HeightCm;
        entity.Bmi = bmi;
        entity.BodyFatPct = r.BodyFatPct;
        entity.SkeletalMuscleKg = r.SkeletalMuscleKg;
        entity.VisceralFatLevel = r.VisceralFatLevel;
        entity.BmrKcal = r.BmrKcal;
        entity.WaistCm = r.WaistCm;
        entity.HipCm = r.HipCm;
        entity.WaistHipRatio = whr;
        entity.ChestCm = r.ChestCm;
        entity.ArmCm = r.ArmCm;
        entity.ThighCm = r.ThighCm;
        entity.RestingHr = r.RestingHr;
        entity.BpSystolic = r.BpSystolic;
        entity.BpDiastolic = r.BpDiastolic;
        entity.Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim();
    }

    /// <summary>
    /// UC50 / NFR-21: only the member themself, MANAGER, the coach of a class the member is ENROLLED in,
    /// or a substitute coach of such a class on today's teaching day (Vietnam time). Receptionists are always forbidden.
    /// </summary>
    private async Task EnsureCanAccessBodyMeasurementsAsync(int memberId, bool isWrite, CancellationToken ct)
    {
        string role = _currentUser.RoleCode;

        if (role == RoleCodes.Manager)
        {
            if (isWrite)
            {
                throw new ForbiddenException("Quản lý chỉ có quyền xem chỉ số cơ thể, không được tạo hoặc chỉnh sửa.");
            }

            bool memberExists = await _extendedRepository.MemberExistsAsync(memberId, ct);
            if (!memberExists)
            {
                throw new NotFoundException($"Không tìm thấy học viên với mã {memberId}.");
            }

            return;
        }

        if (role == RoleCodes.Member)
        {
            if (_currentUser.UserId != memberId)
            {
                throw new ForbiddenException(isWrite
                    ? "Bạn chỉ được ghi nhận chỉ số cơ thể của chính mình."
                    : "Bạn chỉ được xem chỉ số cơ thể của chính mình.");
            }

            return;
        }

        if (role == RoleCodes.Coach)
        {
            DateOnly todayVn = ScheduleTimeHelper.TodayVietnam();
            bool isInScope = await _extendedRepository.IsMemberInCoachScopeAsync(
                _currentUser.UserId,
                memberId,
                ScheduleTimeHelper.VietnamDayStartUtc(todayVn),
                ScheduleTimeHelper.VietnamDayEndExclusiveUtc(todayVn),
                ct);
            if (!isInScope)
            {
                throw new ForbiddenException(
                    "Bạn chỉ có quyền với chỉ số cơ thể của học viên thuộc lớp mình phụ trách (hoặc dạy thay trong ngày dạy).");
            }

            return;
        }

        throw new ForbiddenException(isWrite
            ? "Lễ tân không có quyền ghi nhận chỉ số cơ thể."
            : "Lễ tân không có quyền xem chỉ số cơ thể của học viên.");
    }

    private void EnforceBodyMeasurementEditWindow(BodyMeasurement entity, DateTime now)
    {
        if (entity.RecordedBy != _currentUser.UserId)
        {
            throw new ForbiddenException("Chỉ người đã ghi nhận bản ghi này mới được sửa hoặc xóa.");
        }

        if (now > entity.CreatedAt.AddHours(24))
        {
            throw new BusinessException("Chỉ được sửa hoặc xóa chỉ số cơ thể trong vòng 24 giờ sau khi ghi nhận.");
        }
    }

    private async Task<int> ResolveGlobalDailyLimitAsync(CancellationToken ct)
    {
        int fallback = _geminiOptions.MaxRequestsPerDay > 0 ? _geminiOptions.MaxRequestsPerDay : 100;
        return await _classRepository.GetSettingIntAsync("ai.daily_limit_global", fallback, ct);
    }

    private static string NormalizeLevel(string? requested, string defaultLevel)
    {
        string value = string.IsNullOrWhiteSpace(requested) ? defaultLevel : requested.Trim().ToUpperInvariant();
        return value is "BASIC" or "INTERMEDIATE" or "ADVANCED" ? value : defaultLevel;
    }

    private static string NormalizeSessionFocus(string? requested)
    {
        if (string.IsNullOrWhiteSpace(requested))
        {
            return "BALANCED";
        }

        string value = requested.Trim().ToUpperInvariant();
        return value is "BALANCED" or "TECHNIQUE" or "CONDITIONING" or "RECOVERY" ? value : "BALANCED";
    }

    private static string ResolveTimeSlot(string? requested, TimeOnly startTime)
    {
        if (!string.IsNullOrWhiteSpace(requested))
        {
            string value = requested.Trim().ToUpperInvariant();
            if (value is "MORNING" or "AFTERNOON" or "EVENING")
            {
                return value;
            }
        }

        if (startTime.Hour < 12)
        {
            return "MORNING";
        }

        if (startTime.Hour < 18)
        {
            return "AFTERNOON";
        }

        return "EVENING";
    }

    /// <summary>
    /// Computes an anonymized age bucket from consented member DOBs (never sends raw DOB to AI).
    /// </summary>
    private static string ResolveAgeGroup(
        string? requested,
        IEnumerable<Enrollment> enrollments,
        int? targetMemberId)
    {
        if (!string.IsNullOrWhiteSpace(requested))
        {
            string value = requested.Trim().ToUpperInvariant();
            if (value is "YOUTH" or "YOUNG_ADULT" or "MIDDLE_AGED" or "SENIOR" or "MIXED")
            {
                return value;
            }
        }

        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        var buckets = new HashSet<string>();

        foreach (Enrollment enrollment in enrollments)
        {
            if (targetMemberId.HasValue && enrollment.MemberId != targetMemberId.Value)
            {
                continue;
            }

            MemberProfile? profile = enrollment.Member?.MemberProfile;
            if (profile == null || !profile.AiConsent || profile.DateOfBirth == default)
            {
                continue;
            }

            DateOnly dob = profile.DateOfBirth;
            int age = today.Year - dob.Year;
            if (dob > today.AddYears(-age))
            {
                age--;
            }

            if (age < 16)
            {
                buckets.Add("YOUTH");
            }
            else if (age <= 35)
            {
                buckets.Add("YOUNG_ADULT");
            }
            else if (age <= 55)
            {
                buckets.Add("MIDDLE_AGED");
            }
            else
            {
                buckets.Add("SENIOR");
            }
        }

        if (buckets.Count == 1)
        {
            return buckets.First();
        }

        return "MIXED";
    }

    private async Task<List<string>> GetRecentExerciseNamesAsync(int classId, CancellationToken ct)
    {
        var (recent, _) = await _extendedRepository.GetAiRecommendationsPagedAsync(
            coachId: null, classId: classId, page: 1, pageSize: 2, ct);

        var names = new List<string>();
        foreach (AiRecommendation item in recent)
        {
            if (item.Status != AiStatuses.Done || string.IsNullOrWhiteSpace(item.Result))
            {
                continue;
            }

            try
            {
                List<AiExerciseSuggestion>? parsed = JsonSerializer.Deserialize<List<AiExerciseSuggestion>>(
                    item.Result, ScmsJsonOptions.Default);
                if (parsed == null)
                {
                    continue;
                }

                foreach (AiExerciseSuggestion ex in parsed)
                {
                    if (!string.IsNullOrWhiteSpace(ex.Name) && !names.Contains(ex.Name.Trim()))
                    {
                        names.Add(ex.Name.Trim());
                    }
                }
            }
            catch (JsonException)
            {
                // Ignore malformed historical JSON; anti-repetition is best-effort.
            }
        }

        return names;
    }
}
