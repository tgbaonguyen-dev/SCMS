using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Reporting;

public sealed record ActiveMembershipRow(int Id, string? MemberCode, string MemberName,
    string PlanName, DateOnly StartDate, DateOnly EndDate);

public sealed record PurchasedMembershipRow(int Id, string? MemberCode, string MemberName,
    string PlanName, DateOnly StartDate, DateOnly EndDate, DateTime PurchasedAt, string Status);

public sealed record ActiveClassRow(int Id, string Name, string Status, int EnrolledCount, int Capacity);

public sealed class ReportingRepository
{
    private readonly AppDbContext _db;

    public ReportingRepository(AppDbContext db)
    {
        _db = db;
    }

    private IQueryable<Payment> RevenuePayments(DateTime fromUtc, DateTime toUtc)
        => _db.Payments.AsNoTracking().Where(payment =>
            payment.ReceivedAt >= fromUtc && payment.ReceivedAt < toUtc &&
            !payment.IsDuplicate &&
            (payment.Order.PaidAt != null ||
             (payment.Order.Status == OrderStatuses.Resolved &&
              (payment.Order.Resolution == "ACCEPTED" || payment.Order.Resolution == "TRANSFERRED"))));

    public async Task<(List<PurchasedMembershipRow> Items, int Total)> GetPurchasedMembershipsAsync(
        DateTime fromUtc, DateTime toUtc, int offset, int limit, CancellationToken ct)
    {
        var purchases = RevenuePayments(fromUtc, toUtc)
            .Where(p => p.Order.OrderType == OrderTypes.Membership && p.Order.Membership != null &&
                !string.IsNullOrWhiteSpace(p.Order.Membership.Plan.Name))
            .GroupBy(p => p.OrderId)
            .Select(g => new { OrderId = g.Key, PurchasedAt = g.Min(p => p.ReceivedAt) });
        int total = await purchases.CountAsync(ct);
        var items = await purchases.Join(_db.Orders, p => p.OrderId, o => o.Id,
                (p, o) => new { p.PurchasedAt, Order = o })
            .OrderByDescending(x => x.PurchasedAt).ThenByDescending(x => x.Order.Id)
            .Skip(offset).Take(limit)
            .Select(x => new PurchasedMembershipRow(x.Order.Id, x.Order.Member.MemberProfile!.MemberCode,
                x.Order.Member.FullName, x.Order.Membership!.Plan.Name, x.Order.Membership.StartDate,
                x.Order.Membership.EndDate, x.PurchasedAt, x.Order.Membership.Status))
            .ToListAsync(ct);
        return (items, total);
    }

    public Task<List<RevenuePaymentRow>> GetRevenuePaymentsAsync(
        DateTime fromUtc, DateTime toUtc, string? orderType, string? method, int? collectedBy,
        CancellationToken ct = default)
    {
        IQueryable<Payment> query = RevenuePayments(fromUtc, toUtc);
        if (orderType != null)
        {
            query = query.Where(payment => payment.Order.OrderType == orderType ||
                (orderType == OrderTypes.Class && payment.Order.OrderType == OrderTypes.ClassDifference));
        }

        if (method != null)
        {
            query = query.Where(payment => payment.Method == method);
        }

        if (collectedBy.HasValue)
        {
            query = query.Where(payment => payment.CollectedBy == collectedBy.Value);
        }

        return query.Select(payment => new RevenuePaymentRow(
                payment.ReceivedAt,
                payment.Amount,
                payment.Method,
                payment.Order.OrderType,
                payment.CollectedBy,
                payment.CollectedByNavigation == null ? null : payment.CollectedByNavigation.FullName,
                payment.OrderId,
                payment.Order.Membership == null ? null : payment.Order.Membership.Plan.Name,
                payment.Order.Membership != null && _db.Memberships.Any(m =>
                    m.MemberId == payment.Order.MemberId &&
                    m.Id != payment.Order.MembershipId &&
                    m.CreatedAt < payment.Order.Membership.CreatedAt &&
                    m.Status != MembershipStatuses.Cancelled),
                payment.Order.Enrollment == null ? null : payment.Order.Enrollment.Class.Course.Sport.Name))
            .ToListAsync(ct);
    }

    public async Task<List<RevenueRefundRow>> GetRefundsAsync(DateOnly from, DateOnly to, CancellationToken ct = default)
    {
        List<RevenueRefundRow> directRefunds = await _db.RefundRecords.AsNoTracking()
            .Where(refund => refund.TransferDate >= from && refund.TransferDate <= to &&
                ((refund.OrderId != null && refund.Order!.PaidAt != null) ||
                 (refund.PaymentId != null && !refund.Payment!.IsDuplicate &&
                  refund.Payment.Order.PaidAt != null)))
            .Select(refund => new RevenueRefundRow(
                refund.TransferDate,
                refund.Amount,
                refund.OrderId != null ? refund.Order!.OrderType : refund.Payment!.Order.OrderType,
                refund.PaymentId != null
                    ? refund.Payment!.Method
                    : refund.Order!.Payments.Where(payment => !payment.IsDuplicate)
                        .Select(payment => payment.Method).FirstOrDefault(),
                refund.PaymentId != null
                    ? refund.Payment!.CollectedBy
                    : refund.Order!.Payments.Where(payment => !payment.IsDuplicate)
                        .Select(payment => payment.CollectedBy).FirstOrDefault()))
            .ToListAsync(ct);

        // G01: Enrollment refunds may belong to a transferred-in enrollment whose original payment is on an earlier enrollment in the chain.
        var enrollmentRefunds = await _db.RefundRecords.AsNoTracking()
            .Where(refund => refund.TransferDate >= from && refund.TransferDate <= to && refund.EnrollmentId != null)
            .Select(refund => new { refund.TransferDate, refund.Amount, EnrollmentId = refund.EnrollmentId!.Value })
            .ToListAsync(ct);

        foreach (var item in enrollmentRefunds)
        {
            var chainIds = new HashSet<int> { item.EnrollmentId };
            int currentId = item.EnrollmentId;
            for (int depth = 0; depth < 20; depth++)
            {
                int? prevId = await _db.Enrollments.AsNoTracking()
                    .Where(e => e.TransferredToId == currentId)
                    .Select(e => (int?)e.Id)
                    .FirstOrDefaultAsync(ct);
                if (!prevId.HasValue || !chainIds.Add(prevId.Value))
                {
                    break;
                }

                currentId = prevId.Value;
            }

            var sourcePayment = await _db.Payments.AsNoTracking()
                .Where(payment => !payment.IsDuplicate &&
                    payment.Order.EnrollmentId.HasValue &&
                    chainIds.Contains(payment.Order.EnrollmentId.Value) &&
                    (payment.Order.PaidAt != null ||
                     (payment.Order.Status == OrderStatuses.Resolved &&
                      (payment.Order.Resolution == "ACCEPTED" || payment.Order.Resolution == "TRANSFERRED"))))
                .OrderByDescending(payment => payment.ReceivedAt)
                .Select(payment => new { payment.Order.OrderType, payment.Method, payment.CollectedBy })
                .FirstOrDefaultAsync(ct);

            if (sourcePayment != null)
            {
                directRefunds.Add(new RevenueRefundRow(
                    item.TransferDate,
                    item.Amount,
                    sourcePayment.OrderType,
                    sourcePayment.Method,
                    sourcePayment.CollectedBy));
            }
        }

        return directRefunds;
    }

    public Task<List<ClassReportRow>> GetClassesAsync(
        DateOnly from, DateOnly to, int? sportId, int? courseId, int? coachId, string? status,
        CancellationToken ct = default)
    {
        IQueryable<Class> query = _db.Classes.AsNoTracking().Where(item =>
            item.DeletedAt == null && item.StartDate <= to && item.EndDate >= from);
        if (sportId.HasValue)
        {
            query = query.Where(item => item.Course.SportId == sportId.Value);
        }

        if (courseId.HasValue)
        {
            query = query.Where(item => item.CourseId == courseId.Value);
        }

        if (coachId.HasValue)
        {
            query = query.Where(item => item.CoachId == coachId.Value);
        }

        if (status != null)
        {
            query = query.Where(item => item.Status == status);
        }

        // G05: Count unrecorded sessions within the requested Vietnam date range [from, to].
        DateTime fromUtc = from.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
        DateTime toUtc = to.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);

        return query.OrderBy(item => item.StartDate).ThenBy(item => item.Id)
            .Select(item => new ClassReportRow(
                item.Id,
                item.Name,
                item.Course.SportId,
                item.CourseId,
                item.CoachId,
                item.Status,
                item.Capacity,
                item.Course.MinCapacity,
                item.Enrollments.Count(enrollment => enrollment.Status == EnrollmentStatuses.Enrolled),
                item.Course.StandardSessions,
                item.Sessions.Count(session => session.Status != SessionStatuses.Cancelled),
                item.Sessions.Count(session => session.Status == SessionStatuses.Completed),
                item.Sessions.Count(session => session.Status == SessionStatuses.Completed &&
                    session.StartsAt >= fromUtc && session.StartsAt < toUtc &&
                    (session.Attendances.Any(a =>
                        (a.Status == AttendanceStatuses.Present || a.Status == AttendanceStatuses.Late) &&
                        !session.SessionResults.Any(r => r.MemberId == a.MemberId)) ||
                     (!session.Attendances.Any() && !session.SessionResults.Any()))),
                item.ClassReviews.Any() ? item.ClassReviews.Average(review => (double?)review.ClassRating) : null,
                item.ClassReviews.Any() ? item.ClassReviews.Average(review => (double?)review.CoachRating) : null,
                item.Course.Sport.Name,
                item.Coach.FullName,
                item.ClassReviews.Count))
            .ToListAsync(ct);
    }

    public Task<List<ActiveClassRow>> GetActiveClassOccupancyAsync(CancellationToken ct = default)
    {
        return _db.Classes.AsNoTracking()
            .Where(item => item.DeletedAt == null &&
                (item.Status == ClassStatuses.Open || item.Status == ClassStatuses.Ongoing))
            .OrderBy(item => item.Name).ThenBy(item => item.Id)
            .Select(item => new ActiveClassRow(item.Id, item.Name, item.Status,
                item.Enrollments.Count(enrollment => enrollment.Status == EnrollmentStatuses.Enrolled), item.Capacity))
            .ToListAsync(ct);
    }

    public Task<List<AttendanceReportRow>> GetAttendanceAsync(
        DateTime fromUtc, DateTime toUtc, int? classId, int? sportId, int? courseId, int? coachId,
        CancellationToken ct = default)
    {
        IQueryable<Attendance> query = _db.Attendances.AsNoTracking().Where(attendance =>
            attendance.Session.Class.DeletedAt == null &&
            attendance.Session.StartsAt >= fromUtc && attendance.Session.StartsAt < toUtc &&
            attendance.Session.AttendanceLockedAt != null);
        if (classId.HasValue)
        {
            query = query.Where(attendance => attendance.Session.ClassId == classId.Value);
        }

        if (sportId.HasValue)
        {
            query = query.Where(attendance => attendance.Session.Class.Course.SportId == sportId.Value);
        }

        if (courseId.HasValue)
        {
            query = query.Where(attendance => attendance.Session.Class.CourseId == courseId.Value);
        }

        if (coachId.HasValue)
        {
            query = query.Where(attendance => attendance.Session.Class.CoachId == coachId.Value);
        }

        return query.Select(attendance => new AttendanceReportRow(
            attendance.Session.ClassId,
            attendance.Session.Class.Name,
            attendance.Status,
            attendance.Session.Class.Course.Sport.Name,
            attendance.Session.Class.Coach.FullName)).ToListAsync(ct);
    }

    public Task<List<MemberDailyRow>> GetNewMembersAsync(DateTime fromUtc, DateTime toUtc, string? status,
        CancellationToken ct = default)
    {
        return _db.Users.AsNoTracking()
            .Where(user => user.Role.Code == RoleCodes.Member &&
                user.CreatedAt >= fromUtc && user.CreatedAt < toUtc &&
                (status == null || _db.Memberships.Any(m => m.MemberId == user.Id && m.Status == status)))
            .Select(user => new MemberDailyRow(user.CreatedAt)).ToListAsync(ct);
    }

    public Task<List<MemberDailyRow>> GetCheckInsAsync(DateTime fromUtc, DateTime toUtc, string? status,
        CancellationToken ct = default)
    {
        return _db.CheckIns.AsNoTracking()
            .Where(checkIn => checkIn.CheckedInAt >= fromUtc && checkIn.CheckedInAt < toUtc &&
                (status == null || _db.Memberships.Any(m => m.MemberId == checkIn.MemberId && m.Status == status)))
            .Select(checkIn => new MemberDailyRow(checkIn.CheckedInAt)).ToListAsync(ct);
    }

    private IQueryable<SCMS.Domain.Entities.Membership> ActiveMemberships(DateOnly today)
        => _db.Memberships.AsNoTracking().Where(membership =>
            membership.Status == MembershipStatuses.Active &&
            membership.StartDate <= today && membership.EndDate >= today);

    public Task<int> CountActiveMembershipsAsync(DateOnly today, CancellationToken ct = default)
        => ActiveMemberships(today).CountAsync(ct);

    public Task<List<ActiveMembershipRow>> GetActiveMembershipsAsync(DateOnly today,
        int offset, int limit, CancellationToken ct)
        => ActiveMemberships(today)
            .OrderBy(m => m.EndDate).ThenBy(m => m.Id)
            .Skip(offset).Take(limit)
            .Select(m => new ActiveMembershipRow(m.Id, m.Member.MemberProfile!.MemberCode,
                m.Member.FullName, m.Plan.Name, m.StartDate, m.EndDate))
            .ToListAsync(ct);

    public Task<List<ExpiringMembershipRow>> GetExpiringMembershipsAsync(
        DateOnly today, int reminderDays = 7, CancellationToken ct = default)
    {
        DateOnly through = today.AddDays(reminderDays);
        return _db.Memberships.AsNoTracking()
            .Where(membership => membership.Status == MembershipStatuses.Active &&
                membership.EndDate >= today && membership.EndDate <= through)
            .OrderBy(membership => membership.EndDate)
            .Select(membership => new ExpiringMembershipRow(
                membership.Id, membership.MemberId, membership.Member.FullName, membership.EndDate,
                _db.Memberships.Any(next => next.MemberId == membership.MemberId &&
                    next.Status == MembershipStatuses.PendingStart &&
                    next.StartDate == membership.EndDate.AddDays(1))))
            .ToListAsync(ct);
    }

    public Task<List<OwnCashRow>> GetOwnCashAsync(int collectedBy, DateTime fromUtc, DateTime toUtc,
        CancellationToken ct = default)
    {
        return _db.Payments.AsNoTracking()
            .Where(payment => payment.CollectedBy == collectedBy && payment.Method == "CASH" &&
                payment.ReceivedAt >= fromUtc && payment.ReceivedAt < toUtc)
            .OrderByDescending(payment => payment.ReceivedAt)
            .Select(payment => new OwnCashRow(
                payment.Id,
                payment.OrderId,
                payment.Order.OrderCode,
                payment.Amount,
                payment.ReceivedAt,
                payment.Order.Member.FullName,
                payment.Order.Member.MemberProfile != null ? payment.Order.Member.MemberProfile.MemberCode : null,
                payment.Order.Membership != null
                    ? payment.Order.Membership.Plan.Name
                    : payment.Order.Enrollment != null
                        ? payment.Order.Enrollment.Class.Name
                        : payment.Order.OrderType,
                payment.Invoices.OrderByDescending(inv => inv.IssuedAt).Select(inv => (int?)inv.Id).FirstOrDefault(),
                payment.Invoices.OrderByDescending(inv => inv.IssuedAt).Select(inv => inv.ReceiptNo).FirstOrDefault(),
                payment.Note))
            .ToListAsync(ct);
    }

    public async Task<int> CountNeedsReviewAsync(CancellationToken ct = default)
    {
        int reviewOrders = await _db.Orders.AsNoTracking()
            .CountAsync(order => order.Status == OrderStatuses.NeedsReview, ct);
        int duplicatePayments = await _db.Payments.AsNoTracking()
            .CountAsync(payment => payment.IsDuplicate && payment.DuplicateResolvedAt == null, ct);
        int awaitingRefunds = await _db.Enrollments.AsNoTracking()
            .CountAsync(enrollment => enrollment.Status == EnrollmentStatuses.AwaitingRefund, ct);
        return reviewOrders + duplicatePayments + awaitingRefunds;
    }
}
