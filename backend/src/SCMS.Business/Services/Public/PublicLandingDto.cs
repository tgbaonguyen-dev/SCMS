using SCMS.Business.Services.Membership.MembershipPlans;

namespace SCMS.Business.Services.Public;

public class PublicLandingDto
{
    public IReadOnlyList<PublicSportDto> FeaturedSports { get; init; } = [];
    public IReadOnlyList<PublicMembershipPlanDto> ActivePlans { get; init; } = [];
    public IReadOnlyList<OpeningHourDto> OpeningHours { get; init; } = [];
    public int OpenClassCount { get; init; }
}
