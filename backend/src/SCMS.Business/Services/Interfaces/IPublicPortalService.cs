using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Public;

namespace SCMS.Business.Services.Interfaces;

public interface IPublicPortalService
{
    Task<PublicLandingDto> GetLandingAsync(CancellationToken ct = default);

    Task<PagedResult<PublicClassListItemDto>> GetOpenClassesAsync(
        int? sportId,
        int? courseId,
        string? level,
        DateOnly? fromDate,
        DateOnly? toDate,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<PublicClassDetailDto> GetClassDetailAsync(int id, CancellationToken ct = default);

    Task<PagedResult<PublicCoachDto>> GetCoachesAsync(
        int? sportId,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<PublicCoachDetailDto> GetCoachDetailAsync(int id, CancellationToken ct = default);

    Task<IReadOnlyList<OpeningHourDto>> GetOpeningHoursAsync(CancellationToken ct = default);
}
