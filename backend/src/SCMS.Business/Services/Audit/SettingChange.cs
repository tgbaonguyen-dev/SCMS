namespace SCMS.Business.Services.Audit;

public sealed record SettingChange(string Key, string Value, string RowVersion);
