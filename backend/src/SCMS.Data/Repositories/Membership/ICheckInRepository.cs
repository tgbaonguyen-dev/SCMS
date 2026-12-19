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

    Task<DateTime?> GetLatestCheckedInAtAsync(int memberId, CancellationToken ct = default)
        => Task.FromResult<DateTime?>(null);

    Task<bool> HasCurrentEnrollmentAsync(int memberId, CancellationToken ct = default);

    void Add(CheckIn checkIn);
}
