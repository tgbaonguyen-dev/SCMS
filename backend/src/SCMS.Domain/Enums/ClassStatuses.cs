namespace SCMS.Domain.Enums;

/// <summary>
/// Canonical class lifecycle statuses matching docs/db/v1.2-2026-12-02/scms.dbml.
/// </summary>
public static class ClassStatuses
{
    public const string Draft = "DRAFT";
    public const string Open = "OPEN";
    public const string Ongoing = "ONGOING";
    public const string Finished = "FINISHED";
    public const string Cancelled = "CANCELLED";
}
