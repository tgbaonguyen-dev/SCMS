namespace SCMS.Business.Services.Scheduling.Enrollments;

public class ClassBookingCheckDto
{
    public bool CanEnroll { get; init; }
    public int SeatsLeft { get; init; }
    public IReadOnlyList<string> Reasons { get; init; } = [];
    public string? ConflictingClassName { get; init; }
}
