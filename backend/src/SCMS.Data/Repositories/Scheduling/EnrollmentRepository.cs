using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Scheduling;

public class EnrollmentRepository : IEnrollmentRepository
{
    private readonly AppDbContext _db;

    public EnrollmentRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<Class?> GetClassForEnrollmentAsync(int classId, CancellationToken ct = default)
    {
        return _db.Classes
            .Include(c => c.Course)
            .Include(c => c.Sessions.Where(s => s.Status != SessionStatuses.Cancelled))
            .Include(c => c.Enrollments.Where(e =>
                e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment))
            .AsSplitQuery()
            .FirstOrDefaultAsync(c => c.Id == classId && c.DeletedAt == null, ct);
    }

    public Task<User?> GetActiveMemberAsync(int memberId, CancellationToken ct = default)
    {
        // FR-1.2: receptionists may enroll PENDING_ACTIVATION members at the counter too.
        return _db.Users
            .AsNoTracking()
            .Include(u => u.MemberProfile)
            .Include(u => u.Role)
            .FirstOrDefaultAsync(u =>
                u.Id == memberId &&
                (u.Status == AccountStatusCodes.Active || u.Status == AccountStatusCodes.PendingActivation) &&
                u.Role.Code == RoleCodes.Member, ct);
    }

    public async Task<IReadOnlyList<Enrollment>> GetMemberActiveEnrollmentsWithSessionsAsync(
        int memberId,
        CancellationToken ct = default)
    {
        return await _db.Enrollments
            .AsNoTracking()
            .Include(e => e.Class).ThenInclude(c => c.Course)
            .Include(e => e.Class).ThenInclude(c => c.Sessions.Where(s => s.Status == SessionStatuses.Scheduled))
            .AsSplitQuery()
            .Where(e =>
                e.MemberId == memberId &&
                (e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment) &&
                e.Class.DeletedAt == null &&
                (e.Class.Status == ClassStatuses.Open || e.Class.Status == ClassStatuses.Ongoing))
            .ToListAsync(ct);
    }

    public Task<Enrollment?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Enrollments
            .Include(e => e.Class).ThenInclude(c => c.Sessions)
            .Include(e => e.OrderEnrollments)
            // Difference orders created from this (cancelled-class) enrollment, with their target enrollment (UC33).
            .Include(e => e.OrderSourceEnrollments).ThenInclude(o => o.Enrollment)
            .AsSplitQuery()
            .FirstOrDefaultAsync(e => e.Id == id, ct);
    }

    public Task<bool> OrderCodeExistsAsync(string orderCode, CancellationToken ct = default)
    {
        return _db.Orders.AsNoTracking().AnyAsync(o => o.OrderCode == orderCode, ct);
    }

    public async Task<IReadOnlyList<Class>> GetUnreviewedClassesAsync(int memberId, CancellationToken ct)
    {
        return await _db.Classes.AsNoTracking()
            .Where(c => c.DeletedAt == null && c.Status == ClassStatuses.Finished &&
                c.Enrollments.Any(e => e.MemberId == memberId && e.Status == EnrollmentStatuses.Enrolled) &&
                !c.ClassReviews.Any(r => r.MemberId == memberId))
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<Session>> GetMemberSessionsAsync(
        int memberId,
        DateTime? fromUtc,
        DateTime? toUtc,
        CancellationToken ct = default)
    {
        IQueryable<Session> query = _db.Sessions
            .AsNoTracking()
            .Where(s =>
                s.Class.DeletedAt == null &&
                s.Status != SessionStatuses.Draft &&
                s.Class.Enrollments.Any(e =>
                    e.MemberId == memberId && e.Status == EnrollmentStatuses.Enrolled));

        if (fromUtc.HasValue)
        {
            DateTime start = fromUtc.Value;
            query = query.Where(s => s.EndsAt > start);
        }

        if (toUtc.HasValue)
        {
            DateTime end = toUtc.Value;
            query = query.Where(s => s.StartsAt < end);
        }

        return await query
            .Include(s => s.Class).ThenInclude(c => c.Course).ThenInclude(co => co.Sport)
            .Include(s => s.Class).ThenInclude(c => c.Enrollments.Where(e => e.MemberId == memberId))
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .OrderBy(s => s.StartsAt)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<Order>> GetMemberPendingOrdersAsync(int memberId, CancellationToken ct = default)
    {
        return await _db.Orders
            .AsNoTracking()
            .Include(o => o.Enrollment).ThenInclude(e => e!.Class)
            .Include(o => o.Membership).ThenInclude(m => m!.Plan)
            .Where(o => o.MemberId == memberId && o.Status == OrderStatuses.Pending)
            .OrderBy(o => o.ExpiresAt)
            .ToListAsync(ct);
    }

    public Task<SCMS.Domain.Entities.Membership?> GetMemberActiveMembershipAsync(int memberId, CancellationToken ct = default)
    {
        return _db.Memberships
            .AsNoTracking()
            .Include(m => m.Plan)
            .FirstOrDefaultAsync(m => m.MemberId == memberId && m.Status == MembershipStatuses.Active, ct);
    }

    public async Task<IReadOnlyList<Enrollment>> GetMemberAwaitingChoiceEnrollmentsAsync(
        int memberId,
        CancellationToken ct = default)
    {
        return await _db.Enrollments
            .AsNoTracking()
            .Include(e => e.Class)
                .ThenInclude(c => c.Course)
                    .ThenInclude(co => co.Sport)
            .Where(e => e.MemberId == memberId && e.Status == EnrollmentStatuses.AwaitingChoice)
            .OrderBy(e => e.ChoiceDeadline)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<Session>> GetCoachSessionsAsync(
        int coachId,
        DateTime? fromUtc,
        DateTime? toUtc,
        CancellationToken ct = default)
    {
        IQueryable<Session> query = _db.Sessions
            .AsNoTracking()
            .Where(s =>
                s.CoachId == coachId &&
                s.Class.DeletedAt == null &&
                s.Status != SessionStatuses.Draft);

        if (fromUtc.HasValue)
        {
            DateTime start = fromUtc.Value;
            query = query.Where(s => s.EndsAt > start);
        }

        if (toUtc.HasValue)
        {
            DateTime end = toUtc.Value;
            query = query.Where(s => s.StartsAt < end);
        }

        return await query
            .Include(s => s.Class).ThenInclude(c => c.Course).ThenInclude(co => co.Sport)
            .Include(s => s.Room)
            .Include(s => s.Coach)
            .AsSplitQuery()
            .OrderBy(s => s.StartsAt)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyDictionary<int, DateTime>> GetFirstActiveSessionStartsAsync(
        IReadOnlyCollection<int> classIds,
        CancellationToken ct = default)
    {
        var result = new Dictionary<int, DateTime>();
        if (classIds.Count == 0)
        {
            return result;
        }

        var rows = await _db.Sessions
            .AsNoTracking()
            .Where(s => classIds.Contains(s.ClassId) && s.Status != SessionStatuses.Cancelled)
            .GroupBy(s => s.ClassId)
            .Select(g => new { ClassId = g.Key, FirstStartsAt = g.Min(s => s.StartsAt) })
            .ToListAsync(ct);

        foreach (var row in rows)
        {
            result[row.ClassId] = row.FirstStartsAt;
        }

        return result;
    }

    public async Task<bool> HasRecognizedPaymentInChainAsync(int enrollmentId, CancellationToken ct = default)
    {
        var chainIds = new HashSet<int> { enrollmentId };
        int currentId = enrollmentId;

        for (int depth = 0; depth < 20; depth++)
        {
            int? prevId = await _db.Enrollments
                .AsNoTracking()
                .Where(e => e.TransferredToId == currentId)
                .Select(e => (int?)e.Id)
                .FirstOrDefaultAsync(ct);

            if (!prevId.HasValue || !chainIds.Add(prevId.Value))
            {
                break;
            }

            currentId = prevId.Value;
        }

        return await _db.Orders
            .AsNoTracking()
            .AnyAsync(o =>
                o.EnrollmentId.HasValue &&
                chainIds.Contains(o.EnrollmentId.Value) &&
                (o.PaidAt != null ||
                 (o.Status == OrderStatuses.Resolved &&
                  (o.Resolution == "ACCEPTED" || o.Resolution == "TRANSFERRED"))), ct);
    }

    public async Task<long> GetRecognizedPaidAmountAsync(int enrollmentId, CancellationToken ct = default)
    {
        var chainIds = new HashSet<int> { enrollmentId };
        int currentId = enrollmentId;

        for (int depth = 0; depth < 20; depth++)
        {
            int? prevId = await _db.Enrollments
                .AsNoTracking()
                .Where(e => e.TransferredToId == currentId)
                .Select(e => (int?)e.Id)
                .FirstOrDefaultAsync(ct);

            if (!prevId.HasValue || !chainIds.Add(prevId.Value))
            {
                break;
            }

            currentId = prevId.Value;
        }

        long? currentClassPrice = await _db.Enrollments
            .AsNoTracking()
            .Where(e => e.Id == enrollmentId)
            .Select(e => (long?)e.Class.Price)
            .FirstOrDefaultAsync(ct);

        if (currentClassPrice.HasValue && currentClassPrice.Value <= 0)
        {
            return 0L;
        }

        long totalReceived = await _db.Payments
            .AsNoTracking()
            .Where(p => !p.IsDuplicate &&
                p.Order.EnrollmentId.HasValue &&
                chainIds.Contains(p.Order.EnrollmentId.Value) &&
                (p.Order.PaidAt != null ||
                 (p.Order.Status == OrderStatuses.Resolved &&
                  (p.Order.Resolution == "ACCEPTED" || p.Order.Resolution == "TRANSFERRED"))))
            .SumAsync(p => p.Amount, ct);

        bool isTransferred = chainIds.Count > 1 || await _db.Orders
            .AsNoTracking()
            .AnyAsync(o => o.EnrollmentId == enrollmentId && o.Status == OrderStatuses.Resolved && o.Resolution == "TRANSFERRED", ct);

        return isTransferred && currentClassPrice.HasValue
            ? Math.Min(totalReceived, currentClassPrice.Value)
            : totalReceived;
    }

    public void Add(Enrollment enrollment)
    {
        _db.Enrollments.Add(enrollment);
    }

    public void AddOrder(Order order)
    {
        _db.Orders.Add(order);
    }

    public void AddNotification(Notification notification)
    {
        _db.Notifications.Add(notification);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
