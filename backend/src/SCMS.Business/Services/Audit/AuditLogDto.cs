using System.Text.Json;

namespace SCMS.Business.Services.Audit;

public sealed record AuditLogDto(long Id, DateTime OccurredAt, int? ActorId, string ActorName,
    string ActorRole, string ActionGroup, string Action, string EntityType, string? EntityId,
    string? EntityCode, string Summary, string? Reason, bool IsEmergency, JsonElement? OldValues, JsonElement? NewValues);
