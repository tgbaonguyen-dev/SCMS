using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Public;

public interface IPublicPortalRepository
{
    Task<IReadOnlyList<Sport>> GetFeaturedSportsAsync(CancellationToken ct = default);

    Task<IReadOnlyDictionary<int, int>> CountOpenClassesBySportAsync(CancellationToken ct);

    Task<(IReadOnlyList<Class> Items, int TotalCount)> GetOpenClassesPagedAsync(
        int? sportId,
        int? courseId,
        string? level,
        DateOnly? fromDate,
        DateOnly? toDate,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<Class?> GetPublicClassDetailAsync(int id, CancellationToken ct = default);

    Task<(IReadOnlyList<(User Coach, int ReviewCount, double? AvgRating)> Items, int TotalCount)> GetPublicCoachesPagedAsync(
        int? sportId,
        int page,
        int pageSize,
        CancellationToken ct = default);

    Task<(User Coach, int ReviewCount, double? AvgRating, IReadOnlyList<Class> OpenClasses)?> GetPublicCoachDetailAsync(
        int id,
        CancellationToken ct = default);

    Task<string?> GetSystemSettingValueAsync(string key, CancellationToken ct = default);
}
