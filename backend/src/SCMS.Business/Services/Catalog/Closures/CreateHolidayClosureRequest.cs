namespace SCMS.Business.Services.Catalog.Closures;

public class CreateHolidayClosureRequest
{
    public string Name { get; set; } = string.Empty;
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public List<SessionClosureActionInput> SessionActions { get; set; } = [];
}
