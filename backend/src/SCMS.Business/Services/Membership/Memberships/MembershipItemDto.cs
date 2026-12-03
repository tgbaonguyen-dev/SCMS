namespace SCMS.Business.Services.Membership.Memberships;

public class MembershipItemDto
{
    public int Id { get; init; }
    public int PlanId { get; init; }
    public string PlanName { get; init; } = string.Empty;
    public short DurationDays { get; init; }
    public DateOnly StartDate { get; init; }
    public DateOnly EndDate { get; init; }
    public long Price { get; init; }
    public string Status { get; init; } = string.Empty;

    public static MembershipItemDto From(SCMS.Domain.Entities.Membership m)
    {
        return new MembershipItemDto
        {
            Id = m.Id,
            PlanId = m.PlanId,
            PlanName = m.Plan?.Name ?? string.Empty,
            DurationDays = m.DurationDays,
            StartDate = m.StartDate,
            EndDate = m.EndDate,
            Price = m.Price,
            Status = m.Status
        };
    }
}
