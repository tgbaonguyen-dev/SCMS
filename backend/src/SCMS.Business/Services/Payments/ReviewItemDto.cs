using SCMS.Business.Common.Time;
using SCMS.Data.Repositories.Payments;

namespace SCMS.Business.Services.Payments;

public sealed record ReviewItemDto(string Type, int Id, int? OrderId, int MemberId,
    string MemberName, string Email, string? Phone, string? OrderCode,
    long ReceivedAmount, string Reason, DateTime CreatedAt, string? OrderType, long? ExpectedAmount,
    string? ClassName, DateOnly? EarliestRefundDate)
{
    public static ReviewItemDto From(ReviewItemRow row) => new(row.Type, row.Id, row.OrderId,
        row.MemberId, row.MemberName, row.Email, row.Phone, row.OrderCode,
        row.ReceivedAmount, row.Reason, row.CreatedAt, row.OrderType, row.ExpectedAmount, row.ClassName,
        row.LastReceivedAt.HasValue ? ScheduleTimeHelper.ToVietnamDate(row.LastReceivedAt.Value) : null);
}
