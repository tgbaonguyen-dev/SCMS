namespace SCMS.Business.Services.Audit;

public sealed record UpdateSettingsRequest(List<SettingChange> Items);
