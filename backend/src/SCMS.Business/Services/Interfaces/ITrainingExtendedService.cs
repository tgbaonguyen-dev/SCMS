using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Training.Core;
using SCMS.Business.Services.Training.Extended;

namespace SCMS.Business.Services.Interfaces;

public interface ITrainingExtendedService
{
    Task<PagedResult<CoachMessageDto>> GetClassMessagesAsync(int classId, int? page, int? pageSize, CancellationToken ct = default);

    Task<CoachMessageDto> SendClassMessageAsync(int classId, SendCoachMessageRequest request, CancellationToken ct = default);

    Task MarkMessageReadAsync(int messageId, CancellationToken ct = default);

    Task<MemberClassTrainingSummaryDto> GetMyClassTrainingSummaryAsync(int classId, CancellationToken ct = default);

    Task<ClassReviewDto> CreateReviewAsync(int classId, CreateClassReviewRequest request, CancellationToken ct = default);

    Task<PagedResult<ClassReviewDto>> GetReviewsAsync(int? classId, int? coachId, int? page, int? pageSize, CancellationToken ct = default);

    Task<CoachReviewSummaryDto> GetCoachReviewSummaryAsync(int coachId, CancellationToken ct = default);
    Task<CoachReviewSummaryDto> GetMyCoachReviewSummaryAsync(int? classId, CancellationToken ct = default);

    Task<IReadOnlyList<BodyMeasurementDto>> GetBodyMeasurementsAsync(int memberId, DateOnly? fromDate, DateOnly? toDate, CancellationToken ct = default);

    Task<BodyMeasurementDto> CreateBodyMeasurementAsync(int memberId, SaveBodyMeasurementRequest request, CancellationToken ct = default);

    Task<BodyMeasurementDto> UpdateBodyMeasurementAsync(int id, SaveBodyMeasurementRequest request, CancellationToken ct = default);

    Task DeleteBodyMeasurementAsync(int id, CancellationToken ct = default);

    Task<AiQuotaDto> GetAiQuotaAsync(CancellationToken ct = default);

    Task<AiRecommendationDto> CreateAiRecommendationAsync(CreateAiRecommendationRequest request, CancellationToken ct = default);

    Task<PagedResult<AiRecommendationDto>> GetAiRecommendationsAsync(int? classId, int? page, int? pageSize, CancellationToken ct = default);

    Task<AiRecommendationDto> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default);

    Task<TrainingPlanDto> ApplyAiRecommendationAsync(int id, ApplyAiRecommendationRequest request, CancellationToken ct = default);
}
