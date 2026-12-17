namespace SCMS.Data.Repositories.Payments;

public sealed record ReviewItemRow(string Type, int Id, int? OrderId, int MemberId,
    string MemberName, string Email, string? Phone, string? OrderCode,
    long ReceivedAmount, string Reason, DateTime CreatedAt, string? OrderType, long? ExpectedAmount,
    string? ClassName, DateTime? LastReceivedAt);
