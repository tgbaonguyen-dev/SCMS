using SCMS.Business.Services.Catalog.Closures;

namespace SCMS.Business.Services.Interfaces;

public interface IHolidayClosureService
{
    Task<IReadOnlyList<HolidayClosureDto>> GetByYearAsync(int? year, CancellationToken ct = default);

    Task<ClosureConflictPreviewDto> PreviewConflictsAsync(
        PreviewHolidayClosureConflictsRequest request,
        CancellationToken ct = default);

    Task<HolidayClosureDto> CreateAsync(CreateHolidayClosureRequest request, CancellationToken ct = default);

    Task<HolidayClosureDto> UpdateAsync(int id, UpdateHolidayClosureRequest request, CancellationToken ct = default);

    Task<ClosureConflictPreviewDto> GetAffectedSessionsAsync(int id, CancellationToken ct = default);

    Task<AffectedSessionDto> PushSessionToEndAsync(
        int holidayId,
        int sessionId,
        PushHolidaySessionRequest request,
        CancellationToken ct = default);

    Task DeleteAsync(int id, CancellationToken ct = default);
}
