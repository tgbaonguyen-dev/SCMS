using SCMS.Data.Repositories.Audit;

namespace SCMS.Business.Services.Audit;

public sealed class SystemSettingsService
{
    private readonly SystemSettingsRepository _settings;

    public SystemSettingsService(SystemSettingsRepository settings)
    {
        _settings = settings;
    }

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
