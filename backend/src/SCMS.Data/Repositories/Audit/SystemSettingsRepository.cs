using Microsoft.EntityFrameworkCore;
using SCMS.Domain.Entities;

namespace SCMS.Data.Repositories.Audit;

public sealed class SystemSettingsRepository
{
    private readonly AppDbContext _db;

    public SystemSettingsRepository(AppDbContext db)
    {
        _db = db;
    }

    public Task<List<SettingRow>> ListAsync(CancellationToken ct) =>
        _db.SystemSettings.AsNoTracking().OrderBy(s => s.GroupName).ThenBy(s => s.Key)
            .Select(s => new SettingRow(s.Key, s.GroupName, s.Value, s.DefaultValue, s.ValueType,
                s.Unit, s.Description, s.UpdatedByNavigation == null ? null : s.UpdatedByNavigation.FullName,
                s.UpdatedAt, EF.Property<uint>(s, "xmin"))).ToListAsync(ct);

    public Task<List<SystemSetting>> GetForUpdateAsync(string[] keys, CancellationToken ct) =>
        _db.SystemSettings.Where(s => keys.Contains(s.Key)).ToListAsync(ct);

    public Task<string?> GetValueAsync(string key, CancellationToken ct) =>
        _db.SystemSettings.AsNoTracking().Where(setting => setting.Key == key)
            .Select(setting => setting.Value).SingleOrDefaultAsync(ct);

    public void AddLog(AuditLog entry) => _db.AuditLogs.Add(entry);
}
