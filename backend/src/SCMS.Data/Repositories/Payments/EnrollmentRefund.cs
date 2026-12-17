namespace SCMS.Data.Repositories.Payments;

public sealed record EnrollmentRefund(long Amount, DateTime? LastReceivedAt, int? OrderId, string? OrderCode);
