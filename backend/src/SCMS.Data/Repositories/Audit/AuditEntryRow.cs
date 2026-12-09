namespace SCMS.Data.Repositories.Audit;

public sealed record AuditEntryRow(long Id, DateTime OccurredAt, int? ActorId, string ActorName,
    string ActorRole, string ActionGroup, string Action, string EntityType, string? EntityId,
    string? EntityCode, string? Reason, bool IsEmergency, string? OldValues, string? NewValues);
