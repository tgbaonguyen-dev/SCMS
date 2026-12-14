using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Scheduling.Classes;

namespace SCMS.Business.Services.Interfaces;

public interface IClassService
{
    Task<PagedResult<ClassListItemDto>> GetListAsync(
        int? sportId,
        int? courseId,
        int? coachId,
        string? status,
        string? search,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<ClassDetailDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<IReadOnlyList<EligibleRoomDto>> GetEligibleRoomsAsync(
        int courseId,
        short maxStudents,
        CancellationToken ct = default);

    Task<PreviewScheduleResponse> PreviewScheduleAsync(
        PreviewScheduleRequest request,
        CancellationToken ct = default);

    Task<ClassDetailDto> CreateAsync(CreateClassRequest request, CancellationToken ct = default);

    Task<ClassDetailDto> UpdateAsync(int id, UpdateClassRequest request, CancellationToken ct = default);

    Task<ClassDetailDto> OpenAsync(int id, CancellationToken ct = default);

    Task<ClassDetailDto> ChangeCoachAsync(int id, ChangeClassCoachRequest request, CancellationToken ct = default);

    Task<ClassDetailDto> CancelAsync(int id, CancelClassRequest request, CancellationToken ct = default);

    Task<ClassDetailDto> DismissLowEnrollmentAsync(int id, CancellationToken ct = default);

    Task DeleteAsync(int id, CancellationToken ct = default);
}
