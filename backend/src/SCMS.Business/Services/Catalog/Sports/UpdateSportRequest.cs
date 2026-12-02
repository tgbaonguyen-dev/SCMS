namespace SCMS.Business.Services.Catalog.Sports;

public class UpdateSportRequest
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
    public string? Status { get; set; }
}
