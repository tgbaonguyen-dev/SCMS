namespace SCMS.Data.Repositories.Audit;

public sealed record SettingRow(string Key, string GroupName, string Value, string DefaultValue,
    string ValueType, string? Unit, string? Description, string? UpdatedByName, DateTime UpdatedAt, uint Version);
