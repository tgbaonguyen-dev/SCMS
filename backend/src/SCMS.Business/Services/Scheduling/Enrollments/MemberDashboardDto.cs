namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberDashboardDto
{
    public IReadOnlyList<MemberScheduleSessionDto> UpcomingSessions { get; init; } = [];
    public MemberActiveMembershipSummaryDto? ActiveMembership { get; init; }
    public IReadOnlyList<MemberPendingOrderDto> PendingOrders { get; init; } = [];
    public IReadOnlyList<MemberTodoItemDto> TodoItems { get; init; } = [];
}
