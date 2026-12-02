namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberTodoItemDto
{
    public string Type { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public int ReferenceId { get; init; }
    public DateTime? Deadline { get; init; }
}
