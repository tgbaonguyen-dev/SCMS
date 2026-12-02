namespace SCMS.Business.Services.Training.Extended;

public class AiQuotaDto
{
    public int UsedToday { get; init; }
    public int DailyLimit { get; init; }
    public int Remaining { get; init; }
}
