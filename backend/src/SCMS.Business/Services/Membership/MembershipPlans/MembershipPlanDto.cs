using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Membership.MembershipPlans;

public class MembershipPlanDto
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public long Price { get; init; }
    public short DurationDays { get; init; }
    public string? Description { get; init; }
    public bool IsActive { get; init; }
    public int SoldCount { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime UpdatedAt { get; init; }

    public static MembershipPlanDto From(MembershipPlan plan, int soldCount = 0)
    {
        return new MembershipPlanDto
        {
            Id = plan.Id,
            Name = plan.Name,
            Price = plan.Price,
            DurationDays = plan.DurationDays,
            Description = plan.Description,
            IsActive = plan.IsOnSale,
            SoldCount = soldCount,
            CreatedAt = plan.CreatedAt,
            UpdatedAt = plan.UpdatedAt
        };
    }
}
