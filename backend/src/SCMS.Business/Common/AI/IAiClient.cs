namespace SCMS.Business.Common.AI;

public interface IAiClient
{
    Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(
        string sportName,
        string? level,
        string? trainingGoal,
        string? extraPrompt,
        CancellationToken ct = default);
}
