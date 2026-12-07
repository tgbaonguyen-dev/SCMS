namespace SCMS.Business.Services.Payments;

public sealed class ResolveOrderRequest
{
    public string Action { get; set; } = string.Empty;
    public int? TargetClassId { get; set; }
    public string? Note { get; set; }
}
