using SCMS.Business.Services.Scheduling.Sessions;

namespace SCMS.Business.Services.Interfaces;

public interface ISessionService
{
    Task<IReadOnlyList<SessionCalendarItemDto>> GetCalendarAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        int? roomId,
        int? coachId,
        int? classId,
        CancellationToken ct = default);

    Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct);

    Task<SessionCalendarItemDto> CreateAsync(CreateSessionRequest request, CancellationToken ct);

    Task<SessionCalendarItemDto> RescheduleAsync(
        int id,
        RescheduleSessionRequest request,
        CancellationToken ct = default);

    Task<SessionCalendarItemDto> CancelAsync(
        int id,
        CancelSessionRequest request,
        CancellationToken ct = default);

    Task<SessionCalendarItemDto> SubstituteCoachAsync(
        int id,
        SubstituteCoachRequest request,
        CancellationToken ct = default);
}
