namespace SCMS.Business.Services.Scheduling.Classes;

public class PreviewScheduleResponse
{
    public DateOnly EndDate { get; init; }
    public IReadOnlyList<ScheduleSlotDto> Sessions { get; init; } = [];
    public IReadOnlyList<ScheduleConflictDto> Conflicts { get; init; } = [];
    public IReadOnlyList<DateOnly> SkippedHolidays { get; init; } = [];
}
