using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Membership.CheckIns;

namespace SCMS.Business.Services.Interfaces;

public interface ICheckInService
{
    Task<CheckInResultDto> CreateAsync(CreateCheckInRequest request, CancellationToken ct = default);

    Task<PagedResult<CheckInListItemDto>> GetListAsync(
        int? memberId,
        DateOnly? fromDate,
        DateOnly? toDate,
        int? page,
        int? pageSize,
        CancellationToken ct = default);
}
