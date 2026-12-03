namespace SCMS.Business.Services.Catalog.Sports;

public class CreateSportRequest
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? ImageUrl { get; set; }
}
