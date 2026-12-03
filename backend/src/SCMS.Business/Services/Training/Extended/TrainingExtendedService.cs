using System.Text.Json;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Training.Core;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Scheduling;
using SCMS.Data.Repositories.Training;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Training.Extended;

public class TrainingExtendedService : ITrainingExtendedService
{
    private readonly ITrainingExtendedRepository _extendedRepository;
    private readonly ITrainingCoreRepository _coreRepository;
    private readonly ITrainingCoreService _coreService;
    private readonly IClassRepository _classRepository;
    private readonly IAiClient _aiClient;
    private readonly GeminiOptions _geminiOptions;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<SaveBodyMeasurementRequest> _bodyValidator;
    private readonly ILogger<TrainingExtendedService> _logger;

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
        ILogger<TrainingExtendedService> logger)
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
        _logger = logger;
    }

    public async Task<PagedResult<CoachMessageDto>> GetClassMessagesAsync(
        int classId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        int? restrictMember = _currentUser.RoleCode == "MEMBER" ? _currentUser.UserId : null;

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
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Content))
        {
            throw new BusinessException("Tiêu đề và nội dung tin nhắn không được để trống.");
        }

        Class? cls = await _coreRepository.GetClassForTrainingAsync(classId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {classId}.");
        }

        if (_currentUser.RoleCode == "COACH" && cls.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn chỉ có quyền gửi tin nhắn cho lớp học mình phụ trách.");
        }

        string scope = request.RecipientScope.Trim().ToUpperInvariant();
        bool isClassWide = scope == "CLASS";
        List<int> recipientIds;

        if (isClassWide)
        {
            recipientIds = cls.Enrollments.Select(e => e.MemberId).Distinct().ToList();
        }
        else if (scope == "MEMBER")
        {
            if (request.MemberIds == null || request.MemberIds.Count == 0)
            {
                throw new BusinessException("Vui lòng chọn ít nhất một học viên nhận tin nhắn.");
            }

            HashSet<int> enrolledIds = cls.Enrollments.Select(e => e.MemberId).ToHashSet();
            recipientIds = request.MemberIds.Distinct().Where(id => enrolledIds.Contains(id)).ToList();
            if (recipientIds.Count == 0)
            {
                throw new BusinessException("Không có học viên hợp lệ thuộc lớp này trong danh sách nhận.");
            }
        }
        else
        {
            throw new BusinessException("Phạm vi người nhận chỉ nhận CLASS hoặc MEMBER.");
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
            SendEmail = request.SendEmail,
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
        _extendedRepository.AddNotifications(recipientIds.Select(uid => new Notification
        {
            UserId = uid,
            EventType = request.IsHomework ? "COACH_HOMEWORK" : "COACH_MESSAGE",
            Title = request.IsHomework ? $"[Bài tập] {message.Title}" : message.Title,
            Content = message.Content,
            Link = $"/members/me/classes/{classId}/training-summary",
            CreatedAt = now
        }));

        await _unitOfWork.SaveChangesAsync(ct);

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
        IReadOnlyList<Attendance> attendances = await _extendedRepository.GetMemberClassAttendancesAsync(classId, memberId, ct);
        IReadOnlyList<SessionResult> results = await _extendedRepository.GetMemberClassResultsAsync(classId, memberId, ct);
        IReadOnlyList<TrainingPlanDto> plans = await _coreService.GetTrainingPlansAsync(classId, memberId, ct);
        PagedResult<ProgressNoteDto> notes = await _coreService.GetProgressNotesAsync(classId, memberId, 1, 50, ct);
        PagedResult<CoachMessageDto> messages = await GetClassMessagesAsync(classId, 1, 50, ct);

        return new MemberClassTrainingSummaryDto
        {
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
                CompletionLevel = r.CompletionLevel,
                Notes = r.Note,
                Metrics = !string.IsNullOrWhiteSpace(r.Metrics)
                    ? JsonSerializer.Deserialize<List<SessionResultMetricDto>>(r.Metrics) ?? []
                    : []
            }).ToList(),
            TrainingPlans = plans,
            ProgressNotes = notes.Items,
            Messages = messages.Items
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
        DateTime finishedAnchor = cls.FinishedAt ?? ScheduleTimeHelper.VietnamDayEndExclusiveUtc(cls.EndDate);
        if (DateTime.UtcNow > finishedAnchor.AddDays(reviewWindowDays))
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

        return ClassReviewDto.From(review);
    }

    public async Task<PagedResult<ClassReviewDto>> GetReviewsAsync(
        int? classId,
        int? coachId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);
        var (items, totalCount) = await _extendedRepository.GetReviewsPagedAsync(
            classId, coachId, safePage, safePageSize, ct);

        return new PagedResult<ClassReviewDto>(
            items.Select(ClassReviewDto.From).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<CoachReviewSummaryDto> GetMyCoachReviewSummaryAsync(
        int? classId,
        CancellationToken ct = default)
    {
        IReadOnlyList<ClassReview> reviews = await _extendedRepository.GetCoachReviewsAsync(
            _currentUser.UserId, classId, ct);

        if (reviews.Count == 0)
        {
            return new CoachReviewSummaryDto { ReviewCount = 0 };
        }

        // UC48: strictly anonymous — NEVER return member ID or name to coach.
        return new CoachReviewSummaryDto
        {
            ReviewCount = reviews.Count,
            AvgClassRating = Math.Round(reviews.Average(r => r.ClassRating), 1),
            AvgCoachRating = Math.Round(reviews.Average(r => r.CoachRating), 1),
            AnonymousComments = reviews
                .Where(r => !string.IsNullOrWhiteSpace(r.Comment))
                .Select(r => r.Comment!)
                .ToList()
        };
    }

    public async Task<IReadOnlyList<BodyMeasurementDto>> GetBodyMeasurementsAsync(
        int memberId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default)
    {
        // UC50: Receptionists are strictly prohibited from accessing member health/body measurements.
        if (_currentUser.RoleCode == "RECEPTIONIST")
        {
            throw new ForbiddenException("Lễ tân không có quyền xem chỉ số cơ thể của học viên.");
        }

        if (_currentUser.RoleCode == "MEMBER" && _currentUser.UserId != memberId)
        {
            throw new ForbiddenException("Bạn chỉ được xem chỉ số cơ thể của chính mình.");
        }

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
        if (_currentUser.RoleCode == "RECEPTIONIST")
        {
            throw new ForbiddenException("Lễ tân không có quyền ghi nhận chỉ số cơ thể.");
        }

        if (_currentUser.RoleCode == "MEMBER" && _currentUser.UserId != memberId)
        {
            throw new ForbiddenException("Bạn chỉ được ghi nhận chỉ số cơ thể của chính mình.");
        }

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
        AiQuotaDto quota = await GetAiQuotaAsync(ct);
        if (quota.Remaining <= 0)
        {
            throw new RateLimitException($"Đã hết hạn mức {quota.DailyLimit} lượt gợi ý AI trong ngày. Bạn có thể dùng lại sau 00:00.");
        }

        // Extra protection for a single shared Gemini API key: cap total daily calls across all coaches.
        if (_geminiOptions.MaxRequestsPerDay > 0)
        {
            DateTime todayStartUtc = ScheduleTimeHelper.VietnamDayStartUtc(ScheduleTimeHelper.TodayVietnam());
            int totalToday = await _extendedRepository.CountAllAiRequestsSinceAsync(todayStartUtc, ct);
            if (totalToday >= _geminiOptions.MaxRequestsPerDay)
            {
                throw new RateLimitException(
                    $"Hệ thống đã chạm trần {_geminiOptions.MaxRequestsPerDay} lượt AI trong ngày để bảo vệ hạn mức API key. Vui lòng thử lại vào ngày mai.");
            }
        }

        Class? cls = await _extendedRepository.GetClassForAiAsync(request.ClassId, ct);
        if (cls == null)
        {
            throw new NotFoundException($"Không tìm thấy lớp học với mã {request.ClassId}.");
        }

        if (_currentUser.RoleCode == "COACH" && cls.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn chỉ có quyền tạo gợi ý AI cho lớp học mình phụ trách.");
        }

        string scope = request.Scope.Trim().ToUpperInvariant();
        string? trainingGoal = null;
        int? targetMemberId = null;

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
                throw new BusinessException("Học viên chưa bật đồng ý chia sẻ dữ liệu ẩn danh cho AI (aiConsent).");
            }

            targetMemberId = enrollment.MemberId;
            trainingGoal = enrollment.Member.MemberProfile.TrainingGoal;
        }
        else if (scope != "CLASS")
        {
            throw new BusinessException("Phạm vi gợi ý AI chỉ nhận CLASS hoặc MEMBER.");
        }

        string sportName = cls.Course.Sport?.Name ?? "Thể thao";
        string courseLevel = cls.Course.Level ?? CourseLevels.Basic;

        // Anonymized snapshot — strictly zero PII, zero PAR-Q+, zero vitals.
        var anonymizedContext = new
        {
            sport = sportName,
            level = courseLevel,
            standardSessions = cls.Course.StandardSessions,
            learningOutcomes = cls.Course.LearningOutcome,
            syllabus = cls.Course.Syllabus,
            scope,
            trainingGoal
        };

        var aiRequest = new AiExerciseRequest
        {
            SportName = sportName,
            Level = courseLevel,
            CourseSyllabus = cls.Course.Syllabus,
            LearningOutcomes = cls.Course.LearningOutcome,
            TrainingGoal = trainingGoal,
            ExtraPrompt = request.ExtraPrompt
        };

        DateTime startedAt = DateTime.UtcNow;
        IReadOnlyList<AiExerciseSuggestion> suggestions;
        try
        {
            suggestions = await _aiClient.GenerateExercisesAsync(aiRequest, ct);
        }
        catch (Exception ex)
        {
            // UC49 Exception 3: failed AI call is recorded with FAILED status and does NOT count toward daily quota.
            DateTime failedAt = DateTime.UtcNow;
            var failedRec = new AiRecommendation
            {
                CoachId = _currentUser.UserId,
                ClassId = cls.Id,
                MemberId = targetMemberId,
                RequestNote = string.IsNullOrWhiteSpace(request.ExtraPrompt) ? null : request.ExtraPrompt.Trim(),
                ContextSnapshot = JsonSerializer.Serialize(anonymizedContext),
                Status = AiStatuses.Failed,
                ErrorMessage = ex.Message,
                CountsTowardLimit = false,
                CreatedAt = startedAt,
                CompletedAt = failedAt
            };
            _extendedRepository.AddAiRecommendation(failedRec);
            await _unitOfWork.SaveChangesAsync(ct);

            _logger.LogError(ex, "AI recommendation failed for class {ClassId}", cls.Id);
            if (ex is RateLimitException)
            {
                throw;
            }

            throw new BusinessException("Không thể tạo gợi ý AI lúc này. Lượt này không bị trừ vào hạn mức ngày, vui lòng thử lại sau.");
        }

        DateTime now = DateTime.UtcNow;
        var rec = new AiRecommendation
        {
            CoachId = _currentUser.UserId,
            ClassId = cls.Id,
            MemberId = targetMemberId,
            RequestNote = string.IsNullOrWhiteSpace(request.ExtraPrompt) ? null : request.ExtraPrompt.Trim(),
            ContextSnapshot = JsonSerializer.Serialize(anonymizedContext),
            Status = AiStatuses.Done,
            Result = JsonSerializer.Serialize(suggestions),
            CountsTowardLimit = true,
            CreatedAt = startedAt,
            CompletedAt = now
        };

        _extendedRepository.AddAiRecommendation(rec);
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
        var (items, totalCount) = await _extendedRepository.GetAiRecommendationsPagedAsync(
            _currentUser.UserId, classId, safePage, safePageSize, ct);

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

        if (_currentUser.RoleCode != "MANAGER" && rec.CoachId != _currentUser.UserId)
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
        if (request.SelectedExercises == null || request.SelectedExercises.Count == 0)
        {
            throw new BusinessException("Vui lòng chọn ít nhất một bài tập để áp dụng vào kế hoạch tập.");
        }

        AiRecommendation? rec = await _extendedRepository.GetAiRecommendationByIdAsync(id, ct);
        if (rec == null)
        {
            throw new NotFoundException($"Không tìm thấy gợi ý AI với mã {id}.");
        }

        if (_currentUser.RoleCode != "MANAGER" && rec.CoachId != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền áp dụng gợi ý AI của HLV khác.");
        }

        string formattedContent = string.Join(
            "\n",
            request.SelectedExercises.Select((ex, idx) =>
                $"{idx + 1}. {ex.Name} ({ex.SetsReps}) — {ex.Notes}"));

        if (request.TargetPlanId.HasValue)
        {
            return await _coreService.UpdateTrainingPlanAsync(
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

        return await _coreService.CreateTrainingPlanAsync(
            rec.ClassId,
            new CreateTrainingPlanRequest
            {
                Scope = rec.MemberId.HasValue ? "MEMBER" : "CLASS",
                MemberId = rec.MemberId,
                Title = request.Title,
                Content = formattedContent,
                EffectiveDate = request.EffectiveDate,
                EffectiveTo = request.EffectiveTo
            },
            ct);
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
}
