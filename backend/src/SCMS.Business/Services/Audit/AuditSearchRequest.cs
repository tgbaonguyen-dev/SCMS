namespace SCMS.Business.Services.Audit;

public sealed class AuditSearchRequest
{
    public string? FromDate { get; set; }
    public string? ToDate { get; set; }
    public string? ActorId { get; set; }
    public string? ActionGroup { get; set; }
    public string? Action { get; set; }
    public string? EntityType { get; set; }
    public string? EntityId { get; set; }
    public string Sort { get; set; } = "desc";
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 50;
}
