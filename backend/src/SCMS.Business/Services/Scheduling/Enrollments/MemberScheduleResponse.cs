namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberScheduleResponse
{
    public IReadOnlyList<MemberScheduleSessionDto> Sessions { get; init; } = [];
    public IReadOnlyList<MemberPendingOrderDto> PendingOrders { get; init; } = [];
}
