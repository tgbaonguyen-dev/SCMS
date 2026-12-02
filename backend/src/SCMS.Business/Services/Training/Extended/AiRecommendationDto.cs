using System.Text.Json;
using SCMS.Business.Common.AI;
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
    public string? ErrorMessage { get; init; }
    public DateTime CreatedAt { get; init; }
    public DateTime? CompletedAt { get; init; }

    public static AiRecommendationDto From(AiRecommendation rec)
    {
        List<AiExerciseSuggestion> exercises = !string.IsNullOrWhiteSpace(rec.Result)
            ? JsonSerializer.Deserialize<List<AiExerciseSuggestion>>(rec.Result) ?? []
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
            ErrorMessage = rec.ErrorMessage,
            CreatedAt = rec.CreatedAt,
            CompletedAt = rec.CompletedAt
        };
    }
}
