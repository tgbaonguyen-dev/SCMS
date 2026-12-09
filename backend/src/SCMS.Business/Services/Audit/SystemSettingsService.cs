using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Audit;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Audit;

public sealed class SystemSettingsService
{
    private readonly SystemSettingsRepository _settings;

    private readonly IUnitOfWork _work;
    private readonly ICurrentUserAccessor _user;

    public SystemSettingsService(SystemSettingsRepository settings, IUnitOfWork work, ICurrentUserAccessor user)
    {
        _settings = settings;
        _work = work;
        _user = user;
    }

    public async Task<List<SystemSettingDto>> UpdateAsync(UpdateSettingsRequest request, CancellationToken ct)
    {
        if (request.Items is not { Count: > 0 and <= 20 })
            throw new ValidationException("Cần chọn ít nhất một cấu hình hợp lệ.");
        var changes = new Dictionary<string, SettingChange>();
        foreach (var item in request.Items)
        {
            if (item == null || string.IsNullOrWhiteSpace(item.Key) || string.IsNullOrWhiteSpace(item.RowVersion) ||
                string.IsNullOrWhiteSpace(item.Value) || !changes.TryAdd(item.Key, item))
                throw new ValidationException("Cấu hình bị trùng hoặc thiếu giá trị hay phiên bản.");
            SettingRules.Validate(item.Key, item.Value);
        }

        List<SystemSettingDto> result = [];
        await _work.ExecuteInTransactionAsync(async token =>
        {
            // Serialize these infrequent manager writes before checking sibling versions.
            await _work.AcquireAdvisoryLockAsync("system-settings:update", token);
            var snapshot = (await ListAsync(token)).ToDictionary(item => item.Key);
            foreach (var change in changes.Values)
            {
                if (!snapshot.TryGetValue(change.Key, out var row))
                    throw new ValidationException("Không tìm thấy cấu hình.");
                if (row.RowVersion != change.RowVersion) throw StaleGroup();
            }
            var settings = await _settings.GetForUpdateAsync(changes.Keys.ToArray(), token);
            foreach (var setting in settings)
            {
                var change = changes[setting.Key];
                if (setting.Value == change.Value) continue;
                _settings.AddLog(new AuditLog
                {
                    Action = "SYSTEM_SETTING_UPDATED",
                    EntityType = "SystemSetting",
                    EntityId = setting.Key,
                    ActorId = _user.UserId,
                    CreatedAt = DateTime.UtcNow,
                    OldValues = JsonSerializer.Serialize(new Dictionary<string, string> { [setting.Key] = setting.Value }),
                    NewValues = JsonSerializer.Serialize(new Dictionary<string, string> { [setting.Key] = change.Value })
                });
                setting.Value = change.Value;
                setting.UpdatedBy = _user.UserId;
            }
            try
            {
                await _work.SaveChangesAsync(token);
            }
            catch (DbUpdateConcurrencyException)
            {
                throw StaleGroup();
            }
            result = await ListAsync(token);
        }, ct);
        return result;
    }

    private static ConflictException StaleGroup() =>
        new("Cấu hình đã được người khác thay đổi, vui lòng tải lại.", "CONCURRENCY_CONFLICT");

    public async Task<List<SystemSettingDto>> ListAsync(CancellationToken ct)
    {
        var rows = await _settings.ListAsync(ct);
        var result = new List<SystemSettingDto>(rows.Count);
        foreach (var group in rows.GroupBy(row => row.GroupName))
        {
            // Keys are sorted by the repository. Any sibling edit invalidates the group's snapshot.
            string version = string.Join(".", group.Select(row => row.Version));
            foreach (var row in group)
            {
                var range = SettingRules.GetRange(row.Key);
                result.Add(new SystemSettingDto(row.Key, row.GroupName, row.Value, row.DefaultValue,
                    row.ValueType, row.Unit, row.Description, row.UpdatedByName, row.UpdatedAt,
                    range?.Min, range?.Max, version));
            }
        }
        return result;
    }
}
