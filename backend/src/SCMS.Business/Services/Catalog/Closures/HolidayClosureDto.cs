using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Catalog.Closures;

public class HolidayClosureDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public int CreatedBy { get; init; }
    public DateTime CreatedAt { get; init; }
    public int PendingAffectedSessionCount { get; init; }

    public static HolidayClosureDto From(HolidayClosure closure, int pendingAffectedSessionCount = 0)
    {
        return new HolidayClosureDto
        {
            Id = closure.Id,
            Name = closure.Name,
            StartDate = closure.StartDate,
            EndDate = closure.EndDate,
            CreatedBy = closure.CreatedBy,
            CreatedAt = closure.CreatedAt,
            PendingAffectedSessionCount = pendingAffectedSessionCount
        };
    }
}
