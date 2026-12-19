using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Data.Repositories;

internal static class MemberQueries
{
    // Confirmed enrollment qualifies before the first session as well as during the course.
    internal static IQueryable<Enrollment> CurrentEnrollments(this AppDbContext db)
        => db.Enrollments.Where(e => e.Status == EnrollmentStatuses.Enrolled &&
            e.Class.DeletedAt == null && (e.Class.Status == ClassStatuses.Open || e.Class.Status == ClassStatuses.Ongoing));
}
