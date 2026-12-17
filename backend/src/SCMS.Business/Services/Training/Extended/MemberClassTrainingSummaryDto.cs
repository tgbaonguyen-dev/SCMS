using SCMS.Business.Services.Training.Core;

namespace SCMS.Business.Services.Training.Extended;

public class MemberClassTrainingSummaryDto
{
    public string? Syllabus { get; init; }
    public DateTime? ReviewDeadline { get; init; }
    public string? ClassStatus { get; init; }
    public int ClassId { get; init; }
    public IReadOnlyList<MemberSessionAttendanceSummaryDto> Attendances { get; init; } = [];
    public IReadOnlyList<MemberSessionResultSummaryDto> Results { get; init; } = [];
    public IReadOnlyList<TrainingPlanDto> TrainingPlans { get; init; } = [];
    public IReadOnlyList<ProgressNoteDto> ProgressNotes { get; init; } = [];
    public IReadOnlyList<CoachMessageDto> Messages { get; init; } = [];
    public ClassReviewDto? MyReview { get; init; }
}
