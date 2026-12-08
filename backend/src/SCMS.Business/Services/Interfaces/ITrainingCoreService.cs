using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Training.Core;

namespace SCMS.Business.Services.Interfaces;

public interface ITrainingCoreService
{
    Task<SessionAttendanceResponse> GetSessionAttendancesAsync(int sessionId, CancellationToken ct = default);

    Task<SessionAttendanceResponse> SaveSessionAttendancesAsync(
        int sessionId,
        SaveAttendancesRequest request,
        CancellationToken ct = default);

    Task<SessionResultsResponse> GetSessionResultsAsync(int sessionId, CancellationToken ct = default);

    Task<SessionResultsResponse> SaveSessionResultsAsync(
        int sessionId,
        SaveSessionResultsRequest request,
        CancellationToken ct = default);

    Task<IReadOnlyList<TrainingPlanDto>> GetTrainingPlansAsync(int classId, int? memberId, CancellationToken ct = default);

    Task<TrainingPlanDto> CreateTrainingPlanAsync(
        int classId,
        CreateTrainingPlanRequest request,
        CancellationToken ct = default);

    Task<TrainingPlanDto> UpdateTrainingPlanAsync(
        int planId,
        UpdateTrainingPlanRequest request,
        CancellationToken ct = default);

    Task DeleteTrainingPlanAsync(int planId, CancellationToken ct = default);

    Task<IReadOnlyList<TrainingPlanVersionDto>> GetTrainingPlanVersionsAsync(int planId, CancellationToken ct = default);

    Task<PagedResult<ProgressNoteDto>> GetProgressNotesAsync(
        int classId,
        int? memberId,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<ProgressNoteDto> CreateProgressNoteAsync(
        int classId,
        CreateProgressNoteRequest request,
        CancellationToken ct = default);

    Task<ProgressNoteDto> UpdateProgressNoteAsync(
        int id,
        UpdateProgressNoteRequest request,
        CancellationToken ct = default);

    Task DeleteProgressNoteAsync(int id, CancellationToken ct = default);

    Task<ClassMemberProfileDto> GetClassMemberProfileAsync(int classId, int memberId, CancellationToken ct = default);
}
