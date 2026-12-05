namespace SCMS.Business.Services.Catalog.Closures;

public class UpdateHolidayClosureRequest
{
    public string Name { get; set; } = string.Empty;
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
}
