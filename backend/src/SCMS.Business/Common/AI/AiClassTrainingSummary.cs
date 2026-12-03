namespace SCMS.Business.Common.AI;

/// <summary>
/// Anonymized aggregate of the most recent sessions of a class (only consenting members are counted).
/// </summary>
public class AiClassTrainingSummary
{
    public int SessionsConsidered { get; set; }

    // Percentage of PRESENT or LATE among recorded attendances, null when nothing was recorded.
    public decimal? AttendanceRatePercent { get; set; }

    // Average completion level (1-5) of recorded results, null when nothing was recorded.
    public decimal? AverageCompletionLevel { get; set; }
}
