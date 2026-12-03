using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Data.Repositories.Support;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Support;

public class SupportTicketService : ISupportTicketService
{
    private readonly ISupportTicketRepository _ticketRepository;
    private readonly IRoomRepository _roomRepository;
    private readonly IEquipmentRepository _equipmentRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateSupportTicketRequest> _createValidator;
    private readonly IValidator<CreateTicketReplyRequest> _replyValidator;
    private readonly IValidator<UpdateTicketStatusRequest> _statusValidator;
    private readonly ILogger<SupportTicketService> _logger;

    public SupportTicketService(
        ISupportTicketRepository ticketRepository,
        IRoomRepository roomRepository,
        IEquipmentRepository equipmentRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateSupportTicketRequest> createValidator,
        IValidator<CreateTicketReplyRequest> replyValidator,
        IValidator<UpdateTicketStatusRequest> statusValidator,
        ILogger<SupportTicketService> logger)
    {
        _ticketRepository = ticketRepository;
        _roomRepository = roomRepository;
        _equipmentRepository = equipmentRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _replyValidator = replyValidator;
        _statusValidator = statusValidator;
        _logger = logger;
    }

    public async Task<PagedResult<SupportTicketListItemDto>> GetListAsync(
        string? status,
        string? category,
        int? memberId,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        // Only Managers and Receptionists can view all tickets; Members and Coaches only see their own.
        bool isTicketHandler = _currentUser.RoleCode == RoleCodes.Manager || _currentUser.RoleCode == RoleCodes.Receptionist;
        int? scopedOwner = isTicketHandler ? memberId : _currentUser.UserId;

        var (items, totalCount) = await _ticketRepository.GetPagedAsync(
            status, category, scopedOwner, safePage, safePageSize, ct);

        return new PagedResult<SupportTicketListItemDto>(
            items.Select(SupportTicketListItemDto.From).ToList(),
            safePage,
            safePageSize,
            totalCount);
    }

    public async Task<SupportTicketDetailDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        SupportTicket? ticket = await _ticketRepository.GetByIdDetailAsync(id, ct);
        if (ticket == null)
        {
            throw new NotFoundException($"Không tìm thấy phiếu hỗ trợ với mã {id}.");
        }

        bool isTicketHandler = _currentUser.RoleCode == RoleCodes.Manager || _currentUser.RoleCode == RoleCodes.Receptionist;
        if (!isTicketHandler && ticket.OwnerId != _currentUser.UserId && ticket.CreatedBy != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền xem phiếu hỗ trợ của người khác.");
        }

        return SupportTicketDetailDto.From(ticket);
    }

    public async Task<SupportTicketDetailDto> CreateAsync(
        CreateSupportTicketRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        string category = request.Category.Trim().ToUpperInvariant();
        if (request.RoomId.HasValue)
        {
            Room? room = await _roomRepository.GetByIdDetailAsync(request.RoomId.Value, ct);
            if (room == null)
            {
                throw new NotFoundException($"Không tìm thấy phòng với mã {request.RoomId.Value}.");
            }
        }

        if (request.EquipmentId.HasValue)
        {
            Equipment? equipment = await _equipmentRepository.GetByIdReadOnlyAsync(request.EquipmentId.Value, ct);
            if (equipment == null)
            {
                throw new NotFoundException($"Không tìm thấy thiết bị với mã {request.EquipmentId.Value}.");
            }
        }

        bool isTicketHandler = _currentUser.RoleCode == RoleCodes.Manager || _currentUser.RoleCode == RoleCodes.Receptionist;
        if (_currentUser.RoleCode == RoleCodes.Coach && category != TicketCategories.Facility)
        {
            throw new ForbiddenException("Huấn luyện viên chỉ được tạo phiếu báo hỏng cơ sở vật chất (FACILITY).");
        }

        if (!isTicketHandler && request.OwnerId.HasValue && request.OwnerId.Value != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền tạo phiếu hỗ trợ hộ người khác.");
        }

        int ownerId = (isTicketHandler && request.OwnerId.HasValue)
            ? request.OwnerId.Value
            : _currentUser.UserId;

        DateTime now = DateTime.UtcNow;
        var ticket = new SupportTicket
        {
            OwnerId = ownerId,
            CreatedBy = _currentUser.UserId,
            Category = category,
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            RoomId = request.RoomId,
            EquipmentId = request.EquipmentId,
            Status = TicketStatuses.New,
            CreatedAt = now,
            UpdatedAt = now
        };

        _ticketRepository.Add(ticket);
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Created support ticket {TicketId} (category={Category})", ticket.Id, ticket.Category);

        SupportTicket? detail = await _ticketRepository.GetByIdDetailAsync(ticket.Id, ct);
        return SupportTicketDetailDto.From(detail ?? ticket);
    }

    public async Task<SupportTicketReplyDto> AddReplyAsync(
        int id,
        CreateTicketReplyRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_replyValidator, request, ct);

        SupportTicket? ticket = await _ticketRepository.GetByIdForUpdateAsync(id, ct);
        if (ticket == null)
        {
            throw new NotFoundException($"Không tìm thấy phiếu hỗ trợ với mã {id}.");
        }

        bool isTicketHandler = _currentUser.RoleCode == RoleCodes.Manager || _currentUser.RoleCode == RoleCodes.Receptionist;
        if (!isTicketHandler && ticket.OwnerId != _currentUser.UserId && ticket.CreatedBy != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền phản hồi phiếu hỗ trợ của người khác.");
        }

        var reply = new SupportTicketReply
        {
            TicketId = ticket.Id,
            AuthorId = _currentUser.UserId,
            Content = request.Content.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        ticket.UpdatedAt = DateTime.UtcNow;
        _ticketRepository.AddReply(reply);
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Added reply {ReplyId} to support ticket {TicketId}", reply.Id, ticket.Id);

        return SupportTicketReplyDto.From(reply);
    }

    public async Task<SupportTicketDetailDto> UpdateStatusAsync(
        int id,
        UpdateTicketStatusRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_statusValidator, request, ct);

        SupportTicket? ticket = await _ticketRepository.GetByIdForUpdateAsync(id, ct);
        if (ticket == null)
        {
            throw new NotFoundException($"Không tìm thấy phiếu hỗ trợ với mã {id}.");
        }

        ticket.Status = request.Status.Trim().ToUpperInvariant();
        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated support ticket {TicketId} status to {Status}", ticket.Id, ticket.Status);

        SupportTicket? detail = await _ticketRepository.GetByIdDetailAsync(ticket.Id, ct);
        return SupportTicketDetailDto.From(detail ?? ticket);
    }
}
