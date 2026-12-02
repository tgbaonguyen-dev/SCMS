namespace SCMS.Domain.Enums;

/// <summary>
/// Canonical enrollment lifecycle statuses matching docs/db/v1.2-2026-12-02/scms.dbml.
/// </summary>
public static class EnrollmentStatuses
{
    public const string PendingPayment = "PENDING_PAYMENT";
    public const string Enrolled = "ENROLLED";
    public const string Expired = "EXPIRED";
    public const string Cancelled = "CANCELLED";
    public const string AwaitingChoice = "AWAITING_CHOICE";
    public const string PendingDecision = "PENDING_DECISION";
    public const string Transferred = "TRANSFERRED";
    public const string AwaitingRefund = "AWAITING_REFUND";
    public const string Refunded = "REFUNDED";
}
