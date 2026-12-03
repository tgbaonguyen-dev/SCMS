using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Membership;

public interface ICheckInRepository
{
    Task<(IReadOnlyList<CheckIn> Items, int TotalCount)> GetPagedAsync(
        int? memberId,
        DateTime? fromUtc,
        DateTime? toUtc,
        int page,
        int pageSize,
        CancellationToken ct = default);

    void Add(CheckIn checkIn);
}
