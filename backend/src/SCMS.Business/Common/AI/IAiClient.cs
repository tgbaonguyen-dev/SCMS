namespace SCMS.Business.Common.AI;

public interface IAiClient
{
    Task<IReadOnlyList<AiExerciseSuggestion>> GenerateExercisesAsync(
        AiExerciseRequest request,
        CancellationToken ct = default);
}
