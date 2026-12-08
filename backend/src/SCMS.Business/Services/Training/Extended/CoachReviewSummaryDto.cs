namespace SCMS.Business.Services.Training.Extended;

public class CoachReviewSummaryDto
{
    public int ReviewCount { get; init; }
    public double? AvgClassRating { get; init; }
    public double? AvgCoachRating { get; init; }
    public IReadOnlyList<string> AnonymousComments { get; init; } = [];
}
