using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Notifications;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Notifications;

public class NotificationService : INotificationService
{
    private readonly INotificationRepository _notificationRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;

    public NotificationService(
        INotificationRepository notificationRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser)
    {
        _notificationRepository = notificationRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
    }

    public async Task<NotificationPagedResponse> GetMyNotificationsAsync(
        bool unreadOnly,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount, unreadCount) = await _notificationRepository.GetPagedForUserAsync(
            _currentUser.UserId, unreadOnly, safePage, safePageSize, ct);

        return new NotificationPagedResponse
        {
            UnreadCount = unreadCount,
            Items = items.Select(NotificationDto.From).ToList(),
            Page = safePage,
            PageSize = safePageSize,
            TotalCount = totalCount
        };
    }

    public async Task MarkReadAsync(long id, CancellationToken ct = default)
    {
        Notification? notification = await _notificationRepository.GetByIdForUserAsync(id, _currentUser.UserId, ct);
        if (notification == null)
        {
            throw new NotFoundException($"Không tìm thấy thông báo với mã {id}.");
        }

        if (notification.ReadAt == null)
        {
            notification.ReadAt = DateTime.UtcNow;
            await _unitOfWork.SaveChangesAsync(ct);
        }
    }

    public async Task MarkAllReadAsync(CancellationToken ct = default)
    {
        List<Notification> unread = await _notificationRepository.GetUnreadForUserAsync(_currentUser.UserId, ct);
        if (unread.Count == 0)
        {
            return;
        }

        DateTime now = DateTime.UtcNow;
        foreach (Notification item in unread)
        {
            item.ReadAt = now;
        }

        await _unitOfWork.SaveChangesAsync(ct);
    }
}
