namespace SCMS.Domain.Enums;

/// <summary>
/// Canonical session lifecycle statuses matching docs/db/v1.2-2026-12-02/scms.dbml.
/// </summary>
public static class SessionStatuses
{
    public const string Draft = "DRAFT";
    public const string Scheduled = "SCHEDULED";
    public const string Completed = "COMPLETED";
    public const string Cancelled = "CANCELLED";
}
