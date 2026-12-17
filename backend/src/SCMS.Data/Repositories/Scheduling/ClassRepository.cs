using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories.Scheduling;

public class ClassRepository : IClassRepository
{
    private readonly AppDbContext _db;

    public ClassRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(IReadOnlyList<Class> Items, int TotalCount)> GetPagedAsync(
        int? sportId,
        int? courseId,
        int? coachId,
        string? status,
        string? search,
        int page,
        int pageSize,
        CancellationToken ct = default)
    {
        IQueryable<Class> query = _db.Classes
            .AsNoTracking()
            .Where(c => c.DeletedAt == null);

        if (sportId.HasValue)
        {
            int targetSport = sportId.Value;
            query = query.Where(c => c.Course.SportId == targetSport);
        }

        if (courseId.HasValue)
        {
            int targetCourse = courseId.Value;
            query = query.Where(c => c.CourseId == targetCourse);
        }

        if (coachId.HasValue)
        {
            int targetCoach = coachId.Value;
            query = query.Where(c =>
                c.CoachId == targetCoach ||
                c.Sessions.Any(s => s.CoachId == targetCoach && s.Status != SessionStatuses.Cancelled));
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            string normStatus = status.Trim().ToUpperInvariant();
            query = query.Where(c => c.Status == normStatus);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            string lower = search.Trim().ToLowerInvariant();
            string folded = AppDbContext.Translate(lower, AppDbContext.Accents, AppDbContext.Letters);
            query = query.Where(c =>
                AppDbContext.Translate(c.Name.ToLower(), AppDbContext.Accents, AppDbContext.Letters).Contains(folded) ||
                AppDbContext.Translate(c.Course.Name.ToLower(), AppDbContext.Accents, AppDbContext.Letters).Contains(folded));
        }

        int totalCount = await query.CountAsync(ct);

        List<Class> items = await query
            .Include(c => c.Course).ThenInclude(co => co.Sport)
            .Include(c => c.Coach)
            .Include(c => c.Room)
            .Include(c => c.Enrollments.Where(e =>
                e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment))
            .AsSplitQuery()
            .OrderByDescending(c => c.CreatedAt)
            .ThenByDescending(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return (items, totalCount);
    }

    public Task<Class?> GetByIdDetailAsync(int id, CancellationToken ct = default)
    {
        return _db.Classes
            .AsNoTracking()
            .Include(c => c.Course).ThenInclude(co => co.Sport)
            .Include(c => c.Coach)
            .Include(c => c.Room)
            .Include(c => c.Sessions).ThenInclude(s => s.Room)
            .Include(c => c.Sessions).ThenInclude(s => s.Coach)
            .Include(c => c.Enrollments.Where(e =>
                e.Status == EnrollmentStatuses.Enrolled || e.Status == EnrollmentStatuses.PendingPayment))
                .ThenInclude(e => e.Member).ThenInclude(m => m.MemberProfile)
            .AsSplitQuery()
            .FirstOrDefaultAsync(c => c.Id == id && c.DeletedAt == null, ct);
    }

    public Task<Class?> GetByIdForUpdateAsync(int id, CancellationToken ct = default)
    {
        return _db.Classes
            .Include(c => c.Course)
            .Include(c => c.Room)
            .Include(c => c.Coach)
            .Include(c => c.Sessions).ThenInclude(s => s.Room)
            .Include(c => c.Enrollments)
                .ThenInclude(e => e.OrderEnrollments)
            .AsSplitQuery()
            .FirstOrDefaultAsync(c => c.Id == id && c.DeletedAt == null, ct);
    }

    public async Task<IReadOnlyList<Room>> GetEligibleRoomsAsync(
        int sportId,
        short minCapacity,
        CancellationToken ct = default)
    {
        return await _db.Rooms
            .AsNoTracking()
            .Where(r =>
                r.Status == ActiveStatuses.Active &&
                r.Capacity >= minCapacity &&
                r.Sports.Any(s => s.Id == sportId && s.DeletedAt == null))
            .OrderBy(r => r.Capacity)
            .ThenBy(r => r.Name)
            .ToListAsync(ct);
    }

    private IQueryable<Enrollment> SharedEnrollments(int classId)
    {
        DateTime now = DateTime.UtcNow;
        var seats = _db.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled ||
            (e.Status == EnrollmentStatuses.PendingPayment &&
             e.OrderEnrollments.Any(o => o.Status == OrderStatuses.Pending && o.ExpiresAt > now)));
        var members = seats.Where(e => e.ClassId == classId).Select(e => e.MemberId);
        return seats.Where(e => e.ClassId != classId && members.Contains(e.MemberId));
    }

    public Task<List<int>> GetSharedClassIdsAsync(int classId, CancellationToken ct)
    {
        return SharedEnrollments(classId).Select(e => e.ClassId).Distinct().ToListAsync(ct);
    }

    public async Task<string?> FindScheduleConflictAsync(int classId, DateTime start, DateTime end, int excludeId, CancellationToken ct)
    {
        var slots = _db.Sessions.Where(s => s.Id != excludeId && s.Status == SessionStatuses.Scheduled &&
            s.StartsAt < end && s.EndsAt > start && s.Class.DeletedAt == null);
        if (await slots.AnyAsync(s => s.ClassId == classId, ct))
        {
            return "Lớp đã có một buổi học khác trong khung giờ này.";
        }

        var conflicts = await SharedEnrollments(classId).Where(e => slots.Any(s => s.ClassId == e.ClassId))
            .GroupBy(e => new { e.ClassId, e.Class.Name })
            .Select(group => new { group.Key.Name, Count = group.Count() })
            .ToListAsync(ct);
        if (conflicts.Count == 0)
        {
            return null;
        }

        string details = string.Join(", ", conflicts.Select(c => $"{c.Name} ({c.Count} học viên)"));
        return $"Trùng lịch với lớp {details}. Vui lòng chọn giờ khác.";
    }

    public Task<User?> GetActiveCoachAsync(int coachId, CancellationToken ct = default)
    {
        return _db.Users
            .AsNoTracking()
            .Include(u => u.Role)
            .Include(u => u.TeachingSports)
            .FirstOrDefaultAsync(u =>
                u.Id == coachId &&
                u.Status == ActiveStatuses.Active &&
                u.Role.Code == RoleCodes.Coach, ct);
    }

    public async Task<IReadOnlyList<Session>> GetOccupiedSessionsInRangeAsync(
        int? roomId,
        int? coachId,
        DateTime fromUtc,
        DateTime toUtc,
        int? excludeClassId = null,
        CancellationToken ct = default)
    {
        IQueryable<Session> query = _db.Sessions
            .AsNoTracking()
            .Include(s => s.Class)
            .Where(s =>
                (s.Status == SessionStatuses.Scheduled || s.Status == SessionStatuses.Completed) &&
                s.StartsAt < toUtc &&
                s.EndsAt > fromUtc &&
                s.Class.DeletedAt == null);

        if (roomId.HasValue && coachId.HasValue)
        {
            int rId = roomId.Value;
            int cId = coachId.Value;
            query = query.Where(s => s.RoomId == rId || s.CoachId == cId);
        }
        else if (roomId.HasValue)
        {
            int rId = roomId.Value;
            query = query.Where(s => s.RoomId == rId);
        }
        else if (coachId.HasValue)
        {
            int cId = coachId.Value;
            query = query.Where(s => s.CoachId == cId);
        }

        if (excludeClassId.HasValue)
        {
            int exId = excludeClassId.Value;
            query = query.Where(s => s.ClassId != exId);
        }

        return await query.OrderBy(s => s.StartsAt).ToListAsync(ct);
    }

    public async Task<int> GetSettingIntAsync(string key, int defaultValue, CancellationToken ct = default)
    {
        string? raw = await GetSettingStringAsync(key, ct);
        return int.TryParse(raw, out int parsed) ? parsed : defaultValue;
    }

    public Task<string?> GetSettingStringAsync(string key, CancellationToken ct = default)
    {
        return _db.SystemSettings
            .AsNoTracking()
            .Where(s => s.Key == key)
            .Select(s => s.Value)
            .FirstOrDefaultAsync(ct);
    }

    public void Add(Class cls)
    {
        _db.Classes.Add(cls);
    }

    public void AddNotifications(IEnumerable<Notification> notifications)
    {
        _db.Notifications.AddRange(notifications);
    }

    public void AddAuditLog(AuditLog log)
    {
        _db.AuditLogs.Add(log);
    }
}
