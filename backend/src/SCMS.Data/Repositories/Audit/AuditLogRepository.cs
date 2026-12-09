using Microsoft.EntityFrameworkCore;

namespace SCMS.Data.Repositories.Audit;

public sealed class AuditLogRepository
{
    private readonly AppDbContext _db;

    public AuditLogRepository(AppDbContext db)
    {
        _db = db;
    }

    public async Task<(List<AuditEntryRow> Rows, int Count)> SearchAsync(DateTime? fromUtc, DateTime? untilUtc,
        string? actor, string? actionGroup, string? action, string? entityType, string? entityCode,
        bool ascending, int offset, int limit, CancellationToken ct)
    {
        var logs = _db.AuditLogs.AsNoTracking().AsQueryable();
        if (fromUtc.HasValue) logs = logs.Where(log => log.CreatedAt >= fromUtc);
        if (untilUtc.HasValue) logs = logs.Where(log => log.CreatedAt < untilUtc);
        if (action != null) logs = logs.Where(log => log.Action == action);
        if (entityType != null) logs = logs.Where(log => log.EntityType.ToUpper() == entityType);
        if (entityCode != null) logs = logs.Where(log => log.EntityId == entityCode || log.EntityCode == entityCode);
        if (actor != null)
        {
            int.TryParse(actor, out int actorId);
            string term = actor.ToLowerInvariant();
            logs = logs.Where(log => log.ActorId == actorId || (log.Actor != null &&
                (log.Actor.FullName.ToLower().Contains(term) || log.Actor.Email.ToLower().Contains(term) ||
                (log.Actor.Phone != null && log.Actor.Phone.Contains(term)))));
        }

        var rows = from log in logs
                   let kind = log.EntityType.ToUpper()
                   let category = log.Action == "ATTENDANCE_OVERRIDE" || log.Action == "SESSION_RESULT_OVERRIDE" ? "TRAINING" :
                       kind == "SYSTEMSETTING" || kind == "ROLE_PERMISSIONS" ? "SETTINGS" :
                       kind == "USER" || kind == "MEMBER" ? "IDENTITY" :
                       kind == "ORDER" || kind == "INVOICE" || kind == "ENROLLMENT" || kind == "MEMBERSHIP" ||
                       log.Action == "REFUND_RECORD" ? "PAYMENTS" : "SCHEDULING"
                   where actionGroup == null || category == actionGroup
                   select new { Log = log, Group = category };

        int count = await rows.CountAsync(ct);
        var ordered = ascending ? rows.OrderBy(row => row.Log.CreatedAt).ThenBy(row => row.Log.Id)
            : rows.OrderByDescending(row => row.Log.CreatedAt).ThenByDescending(row => row.Log.Id);
        var page = await ordered.Skip(offset).Take(limit).Select(row => new AuditEntryRow(
            row.Log.Id, row.Log.CreatedAt, row.Log.ActorId,
            row.Log.Actor == null ? "Hệ thống" : row.Log.Actor.FullName,
            row.Log.Actor == null ? "" : row.Log.Actor.Role.Code,
            row.Group, row.Log.Action, row.Log.EntityType, row.Log.EntityId, row.Log.EntityCode,
            row.Log.Reason, row.Log.IsEmergency, row.Log.OldValues, row.Log.NewValues)).ToListAsync(ct);
        return (page, count);
    }
}
