using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Membership;

public class CheckInRepository : ICheckInRepository
{
    private readonly AppDbContext _db;

    public CheckInRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<CheckIn> Items, int TotalCount)> GetPagedAsync(
        int? memberId,
        DateTime? fromUtc,
        DateTime? toUtc,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<CheckIn> query = _db.CheckIns.AsNoTracking();

        if (memberId.HasValue)
        {
            int targetId = memberId.Value;
            query = query.Where(c => c.MemberId == targetId);
        }

        if (fromUtc.HasValue)
        {
            DateTime start = fromUtc.Value;
            query = query.Where(c => c.CheckedInAt >= start);
        }

        if (toUtc.HasValue)
        {
            DateTime end = toUtc.Value;
            query = query.Where(c => c.CheckedInAt < end);
        }

        int totalCount = await query.CountAsync(ct);

        List<CheckIn> items = await query
            .Include(c => c.Member).ThenInclude(m => m.MemberProfile)
            .Include(c => c.RecordedByNavigation)
            .OrderByDescending(c => c.CheckedInAt)
            .ThenByDescending(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<DateTime?> GetLatestCheckedInAtAsync(int memberId, CancellationToken ct = default)
    {
        return _db.CheckIns
            .AsNoTracking()
            .Where(c => c.MemberId == memberId)
            .OrderByDescending(c => c.CheckedInAt)
            .Select(c => (DateTime?)c.CheckedInAt)
            .FirstOrDefaultAsync(ct);
    }

    public Task<bool> HasCurrentEnrollmentAsync(int memberId, CancellationToken ct = default)
        => _db.CurrentEnrollments().AnyAsync(e => e.MemberId == memberId, ct);

    public void Add(CheckIn checkIn)
    {
        _db.CheckIns.Add(checkIn);
    }
}
