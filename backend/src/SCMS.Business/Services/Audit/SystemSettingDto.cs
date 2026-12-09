namespace SCMS.Business.Services.Audit;

public sealed record SystemSettingDto(string Key, string GroupName, string Value, string DefaultValue,
    string ValueType, string? Unit, string? Description, string? UpdatedByName, DateTime UpdatedAt,
    int? Min, int? Max, string RowVersion);
