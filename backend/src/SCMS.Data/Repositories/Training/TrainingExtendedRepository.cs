using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Training;

public class TrainingExtendedRepository : ITrainingExtendedRepository
{
    private readonly AppDbContext _db;

    public TrainingExtendedRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<CoachMessage> Items, int TotalCount)> GetMessagesPagedAsync(
        int classId,
        int? restrictToMemberId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<CoachMessage> query = _db.CoachMessages
            .AsNoTracking()
            .Where(m => m.ClassId == classId);

        if (restrictToMemberId.HasValue)
        {
            int mId = restrictToMemberId.Value;
            // P05 (UC46): Only return messages where the member is in the recorded recipient list.
            query = query.Where(m => m.CoachMessageRecipients.Any(r => r.MemberId == mId));
        }

        int totalCount = await query.CountAsync(ct);

        List<CoachMessage> items = await query
            .Include(m => m.Coach)
            .Include(m => m.CoachMessageRecipients)
                .ThenInclude(r => r.Member)
            .OrderByDescending(m => m.SentAt)
            .ThenByDescending(m => m.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<CoachMessage?> GetMessageDetailAsync(int id, CancellationToken ct = default)
    {
        return _db.CoachMessages
            .AsNoTracking()
            .Include(m => m.Coach)
            .Include(m => m.CoachMessageRecipients)
                .ThenInclude(r => r.Member)
            .FirstOrDefaultAsync(m => m.Id == id, ct);
    }

    public Task<CoachMessageRecipient?> GetMessageRecipientAsync(int messageId, int memberId, CancellationToken ct = default)
    {
        return _db.CoachMessageRecipients
            .FirstOrDefaultAsync(r => r.MessageId == messageId && r.MemberId == memberId, ct);
    }

    public async Task<IReadOnlyList<Attendance>> GetMemberClassAttendancesAsync(
        int classId,
        int memberId,
        CancellationToken ct = default)
    {
        return await _db.Attendances
            .AsNoTracking()
            .Include(a => a.Session)
            .Where(a => a.MemberId == memberId && a.Session.ClassId == classId)
            .OrderBy(a => a.Session.SeqNo)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<SessionResult>> GetMemberClassResultsAsync(
        int classId,
        int memberId,
        CancellationToken ct = default)
    {
        return await _db.SessionResults
            .AsNoTracking()
            .Include(r => r.Session)
            .Where(r => r.MemberId == memberId && r.Session.ClassId == classId)
            .OrderBy(r => r.Session.SeqNo)
            .ToListAsync(ct);
    }

    public Task<Class?> GetClassForReviewAsync(int classId, CancellationToken ct = default)
    {
        return _db.Classes
            .AsNoTracking()
            .Include(c => c.Course)
            .Include(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
            .FirstOrDefaultAsync(c => c.Id == classId && c.DeletedAt == null, ct);
    }

    public Task<bool> HasMemberReviewedClassAsync(int classId, int memberId, CancellationToken ct = default)
    {
        return _db.ClassReviews
            .AsNoTracking()
            .AnyAsync(r => r.ClassId == classId && r.MemberId == memberId, ct);
    }

    public async Task<(IReadOnlyList<ClassReview> Items, int TotalCount, double? AverageClassRating, double? AverageCoachRating)> GetReviewsPagedAsync(
        int? classId,
        int? coachId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<ClassReview> query = _db.ClassReviews.AsNoTracking();

        if (classId.HasValue)
        {
            int cId = classId.Value;
            query = query.Where(r => r.ClassId == cId);
        }

        if (coachId.HasValue)
        {
            int coId = coachId.Value;
            query = query.Where(r => r.CoachId == coId);
        }

        var summary = await query.GroupBy(r => 1)
            .Select(group => new
            {
                Count = group.Count(),
                ClassRating = group.Average(r => (double)r.ClassRating),
                CoachRating = group.Average(r => (double)r.CoachRating)
            })
            .SingleOrDefaultAsync(ct);

        List<ClassReview> items = await query
            .Include(r => r.Class)
            .Include(r => r.Coach)
            .Include(r => r.Member)
            .OrderByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, summary?.Count ?? 0, summary?.ClassRating, summary?.CoachRating);
    }

    public async Task<IReadOnlyList<ClassReview>> GetCoachReviewsAsync(
        int coachId,
        int? classId,
        CancellationToken ct = default)
    {
        IQueryable<ClassReview> query = _db.ClassReviews
            .AsNoTracking()
            .Where(r => r.CoachId == coachId);

        if (classId.HasValue)
        {
            int cId = classId.Value;
            query = query.Where(r => r.ClassId == cId);
        }

        return await query.OrderByDescending(r => r.CreatedAt).ToListAsync(ct);
    }

    public async Task<IReadOnlyList<BodyMeasurement>> GetBodyMeasurementsAsync(
        int memberId,
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default)
    {
        // BodyMeasurement has Global Query Filter (DeletedAt == null).
        IQueryable<BodyMeasurement> query = _db.BodyMeasurements
            .AsNoTracking()
            .Where(b => b.MemberId == memberId);

        if (fromDate.HasValue)
        {
            DateOnly start = fromDate.Value;
            query = query.Where(b => b.MeasuredOn >= start);
        }

        if (toDate.HasValue)
        {
            DateOnly end = toDate.Value;
            query = query.Where(b => b.MeasuredOn <= end);
        }

        return await query
            .OrderByDescending(b => b.MeasuredOn)
            .ThenByDescending(b => b.Id)
            .ToListAsync(ct);
    }

    public Task<BodyMeasurement?> GetBodyMeasurementForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.BodyMeasurements.FirstOrDefaultAsync(b => b.Id == id, ct);
    }

    public Task<BodyMeasurement?> GetLatestBodyMeasurementAsync(int memberId, CancellationToken ct = default)
    {
        // BodyMeasurement has Global Query Filter (DeletedAt == null).
        return _db.BodyMeasurements
            .AsNoTracking()
            .Where(b => b.MemberId == memberId)
            .OrderByDescending(b => b.MeasuredOn)
            .ThenByDescending(b => b.Id)
            .FirstOrDefaultAsync(ct);
    }

    public Task<bool> IsMemberInCoachScopeAsync(
        int coachId,
        int memberId,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        CancellationToken ct = default)
    {
        return _db.Enrollments
            .AsNoTracking()
            .AnyAsync(e => e.MemberId == memberId
                && e.Status == EnrollmentStatuses.Enrolled
                && e.Class.DeletedAt == null
                && (e.Class.CoachId == coachId
                    || e.Class.Sessions.Any(s => s.CoachId == coachId
                        && s.Status != SessionStatuses.Cancelled
                        && s.StartsAt >= fromUtc
                        && s.StartsAt < toUtcExclusive)), ct);
    }

    public async Task<IReadOnlyList<Session>> GetRecentHeldSessionsAsync(
        int classId,
        DateTime nowUtc,
        int take,
        CancellationToken ct = default)
    {
        return await _db.Sessions
            .AsNoTracking()
            .Include(s => s.Attendances)
            .Include(s => s.SessionResults)
            .Where(s => s.ClassId == classId
                && (s.Status == SessionStatuses.Scheduled || s.Status == SessionStatuses.Completed)
                && s.EndsAt <= nowUtc)
            .OrderByDescending(s => s.StartsAt)
            .Take(take)
            .AsSplitQuery()
            .ToListAsync(ct);
    }

    public Task<int> CountCoachAiRequestsSinceAsync(int coachId, DateTime sinceUtc, CancellationToken ct = default)
    {
        return _db.AiRecommendations
            .AsNoTracking()
            .CountAsync(a => a.CoachId == coachId && a.CountsTowardLimit && a.CreatedAt >= sinceUtc, ct);
    }

    public Task<int> CountAllAiRequestsSinceAsync(DateTime sinceUtc, CancellationToken ct = default)
    {
        return _db.AiRecommendations
            .AsNoTracking()
            .CountAsync(a => a.CountsTowardLimit && a.CreatedAt >= sinceUtc, ct);
    }

    public Task<Class?> GetClassForAiAsync(int classId, CancellationToken ct = default)
    {
        return _db.Classes
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(co => co.Sport)
            .Include(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
                .ThenInclude(e => e.Member).ThenInclude(m => m.MemberProfile)
            .AsSplitQuery()
            .FirstOrDefaultAsync(c => c.Id == classId && c.DeletedAt == null, ct);
    }

    public async Task<(IReadOnlyList<AiRecommendation> Items, int TotalCount)> GetAiRecommendationsPagedAsync(
        int? coachId,
        int? classId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<AiRecommendation> query = _db.AiRecommendations
            .AsNoTracking();

        if (coachId.HasValue)
        {
            int targetCoach = coachId.Value;
            query = query.Where(a => a.CoachId == targetCoach);
        }

        if (classId.HasValue)
        {
            int cId = classId.Value;
            query = query.Where(a => a.ClassId == cId);
        }

        int totalCount = await query.CountAsync(ct);

        List<AiRecommendation> items = await query
            .OrderByDescending(a => a.CreatedAt)
            .ThenByDescending(a => a.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<AiRecommendation?> GetAiRecommendationByIdAsync(int id, CancellationToken ct = default)
    {
        return _db.AiRecommendations
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.Id == id, ct);
    }

    public Task<AiRecommendation?> GetAiRecommendationForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.AiRecommendations
            .FirstOrDefaultAsync(a => a.Id == id, ct);
    }

    public Task<ClassReview?> GetMemberClassReviewAsync(int classId, int memberId, CancellationToken ct = default)
    {
        return _db.ClassReviews
            .AsNoTracking()
            .Include(r => r.Class)
            .Include(r => r.Coach)
            .Include(r => r.Member)
            .FirstOrDefaultAsync(r => r.ClassId == classId && r.MemberId == memberId, ct);
    }

    public Task<bool> MemberExistsAsync(int memberId, CancellationToken ct = default)
    {
        return _db.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == memberId && u.Role.Code == RoleCodes.Member, ct);
    }

    public Task<ClassReview?> GetReviewDetailAsync(int reviewId, CancellationToken ct = default)
    {
        return _db.ClassReviews
            .AsNoTracking()
            .Include(r => r.Class)
            .Include(r => r.Coach)
            .Include(r => r.Member)
            .FirstOrDefaultAsync(r => r.Id == reviewId, ct);
    }

    public Task<TrainingPlan?> GetTrainingPlanByIdAsync(int planId, CancellationToken ct = default)
    {
        return _db.TrainingPlans
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == planId && p.DeletedAt == null && p.Class.DeletedAt == null, ct);
    }

    public void AddMessage(CoachMessage message) => _db.CoachMessages.Add(message);

    public void AddNotifications(IEnumerable<Notification> notifications) => _db.Notifications.AddRange(notifications);

    public void AddReview(ClassReview review) => _db.ClassReviews.Add(review);

    public void AddBodyMeasurement(BodyMeasurement measurement) => _db.BodyMeasurements.Add(measurement);

    public void AddAiRecommendation(AiRecommendation recommendation) => _db.AiRecommendations.Add(recommendation);
}
