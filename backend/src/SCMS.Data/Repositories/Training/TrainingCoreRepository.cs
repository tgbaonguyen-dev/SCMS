using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Training;

public class TrainingCoreRepository : ITrainingCoreRepository
{
    private readonly AppDbContext _db;

    public TrainingCoreRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<Session?> GetSessionWithRosterAndAttendanceAsync(int sessionId, CancellationToken ct = default)
    {
        return _db.Sessions
            .AsNoTracking()
            .Include(s => s.Class)
                .ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
                    .ThenInclude(e => e.Member).ThenInclude(m => m.MemberProfile)
            .Include(s => s.Attendances)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.Class.DeletedAt == null, ct);
    }

    public Task<Session?> GetSessionWithRosterAndAttendanceForUpdateAsync(int sessionId, CancellationToken ct = default)
    {
        return _db.Sessions
            .Include(s => s.Class)
                .ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
                    .ThenInclude(e => e.Member).ThenInclude(m => m.MemberProfile)
            .Include(s => s.Attendances)
            .Include(s => s.SessionResults)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.Class.DeletedAt == null, ct);
    }

    public Task<Session?> GetSessionWithRosterAndResultsAsync(int sessionId, CancellationToken ct = default)
    {
        return _db.Sessions
            .AsNoTracking()
            .Include(s => s.Class)
                .ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
                    .ThenInclude(e => e.Member)
            .Include(s => s.Attendances)
            .Include(s => s.SessionResults)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.Class.DeletedAt == null, ct);
    }

    public Task<Session?> GetSessionWithRosterAndResultsForUpdateAsync(int sessionId, CancellationToken ct = default)
    {
        return _db.Sessions
            .Include(s => s.Class)
                .ThenInclude(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
                    .ThenInclude(e => e.Member)
            .Include(s => s.Attendances)
            .Include(s => s.SessionResults)
            .AsSplitQuery()
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.Class.DeletedAt == null, ct);
    }

    public Task<Class?> GetClassForTrainingAsync(int classId, CancellationToken ct = default)
    {
        return _db.Classes
            .AsNoTracking()
            .Include(c => c.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled))
            .FirstOrDefaultAsync(c => c.Id == classId && c.DeletedAt == null, ct);
    }

    public Task<int?> GetClassCoachIdAsync(int classId, CancellationToken ct = default)
    {
        return _db.Classes
            .AsNoTracking()
            .Where(c => c.Id == classId && c.DeletedAt == null)
            .Select(c => (int?)c.CoachId)
            .FirstOrDefaultAsync(ct);
    }

    public Task<bool> IsMemberEnrolledAsync(int classId, int memberId, CancellationToken ct = default)
    {
        return _db.Enrollments
            .AsNoTracking()
            .AnyAsync(e => e.ClassId == classId
                && e.MemberId == memberId
                && e.Status == EnrollmentStatuses.Enrolled, ct);
    }

    public async Task<IReadOnlyList<int>> GetEnrolledMemberIdsAsync(int classId, CancellationToken ct = default)
    {
        return await _db.Enrollments
            .AsNoTracking()
            .Where(e => e.ClassId == classId && e.Status == EnrollmentStatuses.Enrolled)
            .Select(e => e.MemberId)
            .Distinct()
            .ToListAsync(ct);
    }

    public Task<bool> IsSubstituteCoachOfClassAsync(int classId, int coachId, CancellationToken ct = default)
    {
        return _db.Sessions
            .AsNoTracking()
            .AnyAsync(s => s.ClassId == classId
                && s.CoachId == coachId
                && s.Status != SessionStatuses.Cancelled, ct);
    }

    public Task<Enrollment?> GetEnrolledMemberWithProfileAsync(int classId, int memberId, CancellationToken ct = default)
    {
        return _db.Enrollments
            .AsNoTracking()
            .Include(e => e.Class)
            .Include(e => e.Member).ThenInclude(m => m.MemberProfile)
            .FirstOrDefaultAsync(e => e.ClassId == classId
                && e.MemberId == memberId
                && e.Status == EnrollmentStatuses.Enrolled
                && e.Class.DeletedAt == null, ct);
    }

    public Task<bool> IsSubstituteCoachBetweenAsync(
        int classId,
        int coachId,
        DateTime fromUtc,
        DateTime toUtcExclusive,
        CancellationToken ct = default)
    {
        return _db.Sessions
            .AsNoTracking()
            .AnyAsync(s => s.ClassId == classId
                && s.CoachId == coachId
                && s.Status != SessionStatuses.Cancelled
                && s.StartsAt >= fromUtc
                && s.StartsAt < toUtcExclusive, ct);
    }

    public async Task<IReadOnlyList<TrainingPlan>> GetTrainingPlansAsync(
        int classId,
        int? memberId,
        bool restrictToMemberId,
        CancellationToken ct = default)
    {
        IQueryable<TrainingPlan> query = _db.TrainingPlans
            .AsNoTracking()
            .Where(tp => tp.ClassId == classId && tp.DeletedAt == null && tp.Class.DeletedAt == null);

        if (restrictToMemberId && memberId.HasValue)
        {
            int mId = memberId.Value;
            query = query.Where(tp => tp.MemberId == null || tp.MemberId == mId);
        }
        else if (memberId.HasValue)
        {
            int mId = memberId.Value;
            query = query.Where(tp => tp.MemberId == mId);
        }

        return await query
            .Include(tp => tp.Member)
            .Include(tp => tp.TrainingPlanVersions)
            .AsSplitQuery()
            .OrderByDescending(tp => tp.CreatedAt)
            .ToListAsync(ct);
    }

    public Task<TrainingPlan?> GetTrainingPlanWithVersionsAsync(int id, CancellationToken ct = default)
    {
        return _db.TrainingPlans
            .AsNoTracking()
            .Include(tp => tp.Class)
            .Include(tp => tp.Member)
            .Include(tp => tp.TrainingPlanVersions)
            .AsSplitQuery()
            .FirstOrDefaultAsync(tp => tp.Id == id && tp.DeletedAt == null && tp.Class.DeletedAt == null, ct);
    }

    public Task<TrainingPlan?> GetTrainingPlanWithVersionsForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.TrainingPlans
            .Include(tp => tp.Class)
            .Include(tp => tp.Member)
            .Include(tp => tp.TrainingPlanVersions)
            .AsSplitQuery()
            .FirstOrDefaultAsync(tp => tp.Id == id && tp.DeletedAt == null && tp.Class.DeletedAt == null, ct);
    }

    public async Task<(IReadOnlyList<ProgressNote> Items, int TotalCount)> GetProgressNotesPagedAsync(
        int classId,
        int? memberId,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        // ProgressNote has Global Query Filter (DeletedAt == null).
        IQueryable<ProgressNote> query = _db.ProgressNotes
            .AsNoTracking()
            .Where(pn => pn.ClassId == classId);

        if (memberId.HasValue)
        {
            int mId = memberId.Value;
            query = query.Where(pn => pn.MemberId == mId);
        }

        int totalCount = await query.CountAsync(ct);

        List<ProgressNote> items = await query
            .Include(pn => pn.Member)
            .Include(pn => pn.Coach)
            .OrderByDescending(pn => pn.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<ProgressNote?> GetProgressNoteForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.ProgressNotes
            .Include(pn => pn.Member)
            .Include(pn => pn.Coach)
            .FirstOrDefaultAsync(pn => pn.Id == id, ct);
    }

    public async Task<string> GetSettingStringAsync(string key, string defaultValue, CancellationToken ct = default)
    {
        SystemSetting? setting = await _db.SystemSettings
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Key == key, ct);
        return string.IsNullOrWhiteSpace(setting?.Value) ? defaultValue : setting.Value.Trim();
    }

    public void AddAttendance(Attendance attendance) => _db.Attendances.Add(attendance);

    public void AddSessionResult(SessionResult result) => _db.SessionResults.Add(result);

    public void AddTrainingPlan(TrainingPlan plan) => _db.TrainingPlans.Add(plan);

    public void AddTrainingPlanVersion(TrainingPlanVersion version) => _db.TrainingPlanVersions.Add(version);

    public void AddProgressNote(ProgressNote note) => _db.ProgressNotes.Add(note);

    public void AddNotifications(IEnumerable<Notification> notifications) => _db.Notifications.AddRange(notifications);

    public void AddAuditLog(AuditLog entry) => _db.AuditLogs.Add(entry);
}
