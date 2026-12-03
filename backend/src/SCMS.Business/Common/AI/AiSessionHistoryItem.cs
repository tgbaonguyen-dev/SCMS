namespace SCMS.Business.Common.AI;

/// <summary>
/// One anonymized past session of a member (UC49 rule: recent training history). No names or vitals.
/// </summary>
public class AiSessionHistoryItem
{
    public short SeqNo { get; set; }

    // PRESENT, LATE, ABSENT or null when not recorded.
    public string? AttendanceStatus { get; set; }

    // Completion level 1-5 or null when not recorded.
    public short? CompletionLevel { get; set; }

    // Coach note on the result, truncated to a short length.
    public string? Note { get; set; }
}
