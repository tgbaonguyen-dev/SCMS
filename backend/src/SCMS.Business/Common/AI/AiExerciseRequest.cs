namespace SCMS.Business.Common.AI;

/// <summary>
/// Anonymized input sent to the AI service (strictly zero PII, zero PAR-Q+, zero vitals).
/// </summary>
public class AiExerciseRequest
{
    public string SportName { get; set; } = string.Empty;
    public string Level { get; set; } = "BASIC";
    public string? CourseSyllabus { get; set; }
    public string? LearningOutcomes { get; set; }
    public string? TrainingGoal { get; set; }
    public string? ExtraPrompt { get; set; }

    // MEMBER scope: recent attendance and results of the member in this class (oldest first).
    public List<AiSessionHistoryItem> RecentSessions { get; set; } = [];

    // CLASS scope: aggregate of the last held sessions.
    public AiClassTrainingSummary? ClassSummary { get; set; }

    // MEMBER scope with aiConsent: latest body measurement without vitals.
    public AiBodyMetrics? LatestBodyMetrics { get; set; }
}
