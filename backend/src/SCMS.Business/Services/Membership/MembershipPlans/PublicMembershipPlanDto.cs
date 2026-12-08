using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Membership.MembershipPlans;

public class PublicMembershipPlanDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public long Price { get; init; }
    public short DurationDays { get; init; }
    public string? Description { get; init; }

    public static PublicMembershipPlanDto From(MembershipPlan plan)
    {
        return new PublicMembershipPlanDto
        {
            Id = plan.Id,
            Name = plan.Name,
            Price = plan.Price,
            DurationDays = plan.DurationDays,
            Description = plan.Description
        };
    }
}
