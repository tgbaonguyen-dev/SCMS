using System.Text.Json;
using SCMS.Business.Common.AI;
using SCMS.Business.Common.Json;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Training.Extended;

public class AiRecommendationDto
{
    public int Id { get; init; }
    public int CoachId { get; init; }
    public int ClassId { get; init; }
    public int? MemberId { get; init; }
    public string? ExtraPrompt { get; init; }
    public string Status { get; init; } = string.Empty;
    public IReadOnlyList<AiExerciseSuggestion> Exercises { get; init; } = [];
    public int SkippedUnconsentedCount { get; init; }
    public string? ErrorMessage { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime? CompletedAt { get; init; }

    public static AiRecommendationDto From(AiRecommendation rec)
    {
        List<AiExerciseSuggestion> exercises = !string.IsNullOrWhiteSpace(rec.Result)
            ? JsonSerializer.Deserialize<List<AiExerciseSuggestion>>(rec.Result, ScmsJsonOptions.Default) ?? []
            : [];

        return new AiRecommendationDto
        {
            Id = rec.Id,
            CoachId = rec.CoachId,
            ClassId = rec.ClassId,
            MemberId = rec.MemberId,
            ExtraPrompt = rec.RequestNote,
            Status = rec.Status,
            Exercises = exercises,
            SkippedUnconsentedCount = ReadSkippedUnconsentedCount(rec.ContextSnapshot),
            ErrorMessage = rec.ErrorMessage,
            CreatedAt = rec.CreatedAt,
            CompletedAt = rec.CompletedAt
        };
    }

    private static int ReadSkippedUnconsentedCount(string? contextSnapshot)
    {
        if (string.IsNullOrWhiteSpace(contextSnapshot))
        {
            return 0;
        }

        try
        {
            using JsonDocument doc = JsonDocument.Parse(contextSnapshot);
            if (doc.RootElement.ValueKind == JsonValueKind.Object
                && doc.RootElement.TryGetProperty("skippedUnconsentedCount", out JsonElement prop)
                && prop.TryGetInt32(out int count)
                && count > 0)
            {
                return count;
            }
        }
        catch (JsonException)
        {
            // Older or malformed snapshots simply report 0 skipped members.
        }

        return 0;
    }
}
