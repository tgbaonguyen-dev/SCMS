using SCMS.Business.Services.Scheduling.Enrollments;
using SCMS.Business.Services.Scheduling.Sessions;

namespace SCMS.Business.Services.Interfaces;

public interface IEnrollmentService
{
    Task<EnrollmentResultDto> EnrollAsync(CreateEnrollmentRequest request, CancellationToken ct = default);

    Task<ClassBookingCheckDto> CheckBookingAsync(int classId, int? memberId, CancellationToken ct = default);

    Task<EnrollmentResultDto> CancelAsync(int id, CancelEnrollmentRequest request, CancellationToken ct = default);

    Task<EnrollmentResultDto> ChooseCancelledClassOptionAsync(
        int id,
        CancelledClassChoiceRequest request,
        CancellationToken ct = default);

    Task<MemberDashboardDto> GetMyDashboardAsync(CancellationToken ct = default);

    Task<MemberScheduleResponse> GetMyScheduleAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default);

    Task<IReadOnlyList<SessionCalendarItemDto>> GetMyCoachScheduleAsync(
        DateOnly? fromDate,
        DateOnly? toDate,
        CancellationToken ct = default);
}
