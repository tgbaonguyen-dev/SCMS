namespace SCMS.Business.Services.Scheduling.Enrollments;

public class MemberTodoItemDto
{
    public string Type { get; init; } = string.Empty;
    public string Title { get; init; } = string.Empty;
    public int ReferenceId { get; init; }
    public DateTime? Deadline { get; init; }
    public int? ClassId { get; init; }
    public string? ClassName { get; init; }
    public string? SportName { get; init; }
    public long? PaidAmountVnd { get; init; }
    public string? CancelledReason { get; init; }
}
