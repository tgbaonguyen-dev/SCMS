using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Uploads;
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
    private readonly SupportTicketChanges _changes;
    private readonly IPermissionChecker _permissionChecker;

    public SupportTicketService(
        ISupportTicketRepository ticketRepository,
        IRoomRepository roomRepository,
        IEquipmentRepository equipmentRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateSupportTicketRequest> createValidator,
        IValidator<CreateTicketReplyRequest> replyValidator,
        IValidator<UpdateTicketStatusRequest> statusValidator,
        ILogger<SupportTicketService> logger,
        SupportTicketChanges changes,
        IPermissionChecker? permissionChecker = null)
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
        _changes = changes;
        _permissionChecker = permissionChecker ?? AllowAllPermissionChecker.Instance;
    }

    private async Task<bool> IsTicketHandlerAsync(CancellationToken ct)
    {
        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return true;
        }

        if (_currentUser.RoleCode == RoleCodes.Receptionist)
        {
            return await _permissionChecker.HasPermissionAsync("ticket.handle", ct);
        }

        return false;
    }

    private async Task<int?> GetOwnerScopeAsync(CancellationToken ct)
    {
        if (await IsTicketHandlerAsync(ct))
        {
            return null;
        }

        if (_currentUser.RoleCode == RoleCodes.Receptionist)
        {
            throw new ForbiddenException("Bạn không có quyền xem danh sách phiếu hỗ trợ.");
        }

        return _currentUser.UserId;
    }

    public async Task<Guid> WaitForChangesAsync(Guid? since, CancellationToken ct = default)
    {
        int? scope = await GetOwnerScopeAsync(ct);
        return await _changes.WaitAsync(scope, since, ct);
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

        // Managers and Receptionists with ticket.handle can view tickets; Members and Coaches see their own.
        int? scopedOwner = await GetOwnerScopeAsync(ct) ?? memberId;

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

        bool isTicketHandler = await IsTicketHandlerAsync(ct);
        if (!isTicketHandler && ticket.OwnerId != _currentUser.UserId)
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
        int? roomId = category == TicketCategories.Facility ? request.RoomId : null;
        int? equipmentId = category == TicketCategories.Facility ? request.EquipmentId : null;

        Room? room = null;
        if (roomId.HasValue)
        {
            room = await _roomRepository.GetByIdDetailAsync(roomId.Value, ct);
            if (room == null)
            {
                throw new NotFoundException($"Không tìm thấy phòng với mã {roomId.Value}.");
            }
        }

        if (equipmentId.HasValue)
        {
            Equipment? equipment = await _equipmentRepository.GetByIdReadOnlyAsync(equipmentId.Value, ct);
            if (equipment == null)
            {
                throw new NotFoundException($"Không tìm thấy thiết bị với mã {equipmentId.Value}.");
            }
        }

        if (room != null && equipmentId.HasValue)
        {
            bool belongsToRoom = room.RoomEquipments.Any(re => re.EquipmentId == equipmentId.Value);
            if (!belongsToRoom)
            {
                throw new BusinessException("Thiết bị đã chọn không thuộc phòng này.");
            }
        }

        bool isTicketHandler = await IsTicketHandlerAsync(ct);
        if (_currentUser.RoleCode == RoleCodes.Coach)
        {
            if (category != TicketCategories.Facility)
            {
                throw new ForbiddenException("Huấn luyện viên chỉ được tạo phiếu báo hỏng cơ sở vật chất (FACILITY).");
            }

            if (!await _permissionChecker.HasPermissionAsync("ticket.facility", ct))
            {
                throw new ForbiddenException("Bạn không có quyền báo hỏng cơ sở vật chất.");
            }
        }
        else if (_currentUser.RoleCode == RoleCodes.Receptionist)
        {
            bool isOnBehalf = request.OwnerId.HasValue && request.OwnerId.Value != _currentUser.UserId;
            if (isOnBehalf || category != TicketCategories.Facility)
            {
                if (!isTicketHandler)
                {
                    throw new ForbiddenException("Bạn không có quyền tạo phiếu hỗ trợ này.");
                }
            }
            else if (!isTicketHandler && !await _permissionChecker.HasPermissionAsync("ticket.facility", ct))
            {
                throw new ForbiddenException("Bạn không có quyền báo hỏng cơ sở vật chất.");
            }
        }

        if (!isTicketHandler && request.OwnerId.HasValue && request.OwnerId.Value != _currentUser.UserId)
        {
            throw new ForbiddenException("Bạn không có quyền tạo phiếu hỗ trợ hộ người khác.");
        }

        int ownerId = (isTicketHandler && request.OwnerId.HasValue)
            ? request.OwnerId.Value
            : _currentUser.UserId;

        if (isTicketHandler && request.OwnerId.HasValue && request.OwnerId.Value != _currentUser.UserId)
        {
            bool ownerExists = await _ticketRepository.UserExistsAsync(ownerId, ct);
            if (!ownerExists)
            {
                throw new NotFoundException($"Không tìm thấy người dùng với mã {ownerId}.");
            }
        }

        DateTime now = DateTime.UtcNow;
        var ticket = new SupportTicket
        {
            OwnerId = ownerId,
            CreatedBy = _currentUser.UserId,
            Category = category,
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            RoomId = roomId,
            EquipmentId = equipmentId,
            Status = TicketStatuses.New,
            CreatedAt = now,
            UpdatedAt = now
        };

        if (request.Images == null || request.Images.Count > 3)
        {
            throw new BusinessException("Mỗi phiếu được đính kèm tối đa 3 ảnh.");
        }
        foreach (TicketImageDto image in request.Images)
        {
            string extension = image?.ContentType switch
            {
                "image/jpeg" => ".jpg",
                "image/png" => ".png",
                "image/webp" => ".webp",
                _ => throw new BusinessException("Chỉ nhận ảnh JPG, PNG hoặc WebP.")
            };
            if (image.Content == null || image.Content.Length > 5 * 1024 * 1024 ||
                !ImageHeader.MatchesMagicBytes(extension, image.Content, image.Content.Length))
            {
                throw new BusinessException("Ảnh không đúng định dạng hoặc lớn hơn 5 MB.");
            }
            ticket.Images.Add(new SupportTicketImage
            {
                Position = ticket.Images.Count + 1,
                ContentType = image.ContentType,
                Content = image.Content
            });
        }

        _ticketRepository.Add(ticket);
        await _unitOfWork.SaveChangesAsync(ct);
        _changes.Publish(ownerId);

        // Notify active managers/receptionists of the new ticket, and notify the member if created on their behalf.
        IReadOnlyList<(int UserId, string RoleCode)> handlers = await _ticketRepository.GetActiveTicketHandlersAsync(ct);
        bool hasNotifications = false;
        foreach (var (handlerId, handlerRole) in handlers)
        {
            if (handlerId == _currentUser.UserId)
            {
                continue;
            }

            _ticketRepository.AddNotification(new Notification
            {
                UserId = handlerId,
                EventType = "TICKET_CREATED",
                Title = $"Phiếu hỗ trợ mới HT-{ticket.Id}",
                Content = ticket.Title,
                Link = ResolveTicketNotificationLink(handlerRole),
                CreatedAt = now
            });
            hasNotifications = true;
        }

        if (ownerId != _currentUser.UserId)
        {
            _ticketRepository.AddNotification(new Notification
            {
                UserId = ownerId,
                EventType = "TICKET_CREATED",
                Title = $"Trung tâm đã tạo phiếu hỗ trợ HT-{ticket.Id} giúp bạn",
                Content = ticket.Title,
                Link = "/member/support",
                CreatedAt = now
            });
            hasNotifications = true;
        }

        if (hasNotifications)
        {
            await _unitOfWork.SaveChangesAsync(ct);
        }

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

        int ownerId = 0;
        SupportTicketReplyDto result = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"support-ticket:{id}", innerCt);

            SupportTicket? ticket = await _ticketRepository.GetByIdForUpdateAsync(id, innerCt);
            if (ticket == null)
            {
                throw new NotFoundException($"Không tìm thấy phiếu hỗ trợ với mã {id}.");
            }

            bool isTicketHandler = await IsTicketHandlerAsync(innerCt);
            if (!isTicketHandler && ticket.OwnerId != _currentUser.UserId)
            {
                throw new ForbiddenException("Bạn không có quyền phản hồi phiếu hỗ trợ của người khác.");
            }

            if (ticket.Status == TicketStatuses.Done)
            {
                throw new BusinessException("Phiếu hỗ trợ đã hoàn tất, không thể thêm phản hồi.");
            }

            DateTime now = DateTime.UtcNow;
            var reply = new SupportTicketReply
            {
                TicketId = ticket.Id,
                AuthorId = _currentUser.UserId,
                Content = request.Content.Trim(),
                CreatedAt = now
            };

            ticket.UpdatedAt = now;
            _ticketRepository.AddReply(reply);

            if (ticket.OwnerId != _currentUser.UserId)
            {
                _ticketRepository.AddNotification(new Notification
                {
                    UserId = ticket.OwnerId,
                    EventType = "TICKET_REPLIED",
                    Title = $"Phiếu hỗ trợ HT-{ticket.Id} có phản hồi mới",
                    Content = reply.Content,
                    Link = ResolveTicketNotificationLink(ticket.Owner?.Role?.Code),
                    CreatedAt = now
                });
            }

            await _unitOfWork.SaveChangesAsync(innerCt);

            _logger.LogInformation("Added reply {ReplyId} to support ticket {TicketId}", reply.Id, ticket.Id);

            SupportTicketReply? detail = await _ticketRepository.GetReplyDetailAsync(reply.Id, innerCt);
            ownerId = ticket.OwnerId;
            result = SupportTicketReplyDto.From(detail ?? reply);
        }, ct);

        _changes.Publish(ownerId);

        return result;
    }

    public async Task<SupportTicketDetailDto> UpdateStatusAsync(
        int id,
        UpdateTicketStatusRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_statusValidator, request, ct);

        SupportTicketDetailDto result = null!;
        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"support-ticket:{id}", innerCt);

            SupportTicket? ticket = await _ticketRepository.GetByIdForUpdateAsync(id, innerCt);
            if (ticket == null)
            {
                throw new NotFoundException($"Không tìm thấy phiếu hỗ trợ với mã {id}.");
            }

            if (ticket.Status == TicketStatuses.Done)
            {
                throw new BusinessException("Phiếu hỗ trợ đã hoàn tất, không thể thay đổi trạng thái.");
            }

            string nextStatus = request.Status.Trim().ToUpperInvariant();
            if (!CanTransitionStatus(ticket.Status, nextStatus))
            {
                throw new BusinessException("Trạng thái phiếu chỉ được chuyển một chiều từ Mới sang Đang xử lý hoặc Đã xong.");
            }

            if (nextStatus == TicketStatuses.Done && ticket.SupportTicketReplies.Count == 0)
            {
                throw new BusinessException("Cần có ít nhất một phản hồi trước khi đánh dấu phiếu Đã xong.");
            }

            DateTime now = DateTime.UtcNow;
            ticket.Status = nextStatus;
            ticket.UpdatedAt = now;

            if (ticket.OwnerId != _currentUser.UserId)
            {
                string statusLabel = nextStatus == TicketStatuses.Done ? "Đã xong" : "Đang xử lý";
                _ticketRepository.AddNotification(new Notification
                {
                    UserId = ticket.OwnerId,
                    EventType = "TICKET_UPDATED",
                    Title = $"Phiếu hỗ trợ HT-{ticket.Id} đã chuyển sang trạng thái {statusLabel}",
                    Content = $"Phiếu \"{ticket.Title}\" đã được cập nhật sang trạng thái {statusLabel}.",
                    Link = ResolveTicketNotificationLink(ticket.Owner?.Role?.Code),
                    CreatedAt = now
                });
            }

            await _unitOfWork.SaveChangesAsync(innerCt);

            _logger.LogInformation("Updated support ticket {TicketId} status to {Status}", ticket.Id, ticket.Status);

            SupportTicket? detail = await _ticketRepository.GetByIdDetailAsync(ticket.Id, innerCt);
            result = SupportTicketDetailDto.From(detail ?? ticket);
        }, ct);

        _changes.Publish(result.OwnerId);

        return result;
    }

    private static bool CanTransitionStatus(string currentStatus, string nextStatus)
    {
        return (currentStatus, nextStatus) switch
        {
            (TicketStatuses.New, TicketStatuses.InProgress) => true,
            (TicketStatuses.New, TicketStatuses.Done) => true,
            (TicketStatuses.InProgress, TicketStatuses.Done) => true,
            _ => false
        };
    }

    private static string? ResolveTicketNotificationLink(string? ownerRoleCode)
    {
        return ownerRoleCode switch
        {
            RoleCodes.Member => "/member/support",
            RoleCodes.Coach => "/notifications",
            RoleCodes.Receptionist => "/reception/support",
            RoleCodes.Manager => "/manager/support",
            _ => null
        };
    }
}
