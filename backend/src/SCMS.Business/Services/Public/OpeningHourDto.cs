namespace SCMS.Business.Services.Public;

public class OpeningHourDto
{
    public int Day { get; init; }
    public string Open { get; init; } = string.Empty;
    public string Close { get; init; } = string.Empty;
    public bool Closed { get; init; }
}
