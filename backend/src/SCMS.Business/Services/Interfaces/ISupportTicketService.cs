using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Support;

namespace SCMS.Business.Services.Interfaces;

public interface ISupportTicketService
{
    Task<Guid> WaitForChangesAsync(Guid? since, CancellationToken ct = default);

    Task<PagedResult<SupportTicketListItemDto>> GetListAsync(
        string? status,
        string? category,
        int? memberId,
        int? page,
        int? pageSize,
        CancellationToken ct = default);

    Task<SupportTicketDetailDto> GetByIdAsync(int id, CancellationToken ct = default);

    Task<SupportTicketDetailDto> CreateAsync(CreateSupportTicketRequest request, CancellationToken ct = default);

    Task<SupportTicketReplyDto> AddReplyAsync(int id, CreateTicketReplyRequest request, CancellationToken ct = default);

    Task<SupportTicketDetailDto> UpdateStatusAsync(int id, UpdateTicketStatusRequest request, CancellationToken ct = default);
}
