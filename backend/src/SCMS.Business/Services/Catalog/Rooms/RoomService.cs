using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using FluentValidation;
using Microsoft.Extensions.Logging;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Json;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Validation;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Catalog;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Catalog.Rooms;

public class RoomService : IRoomService
{
    private readonly IRoomRepository _roomRepository;
    private readonly ISportRepository _sportRepository;
    private readonly IEquipmentRepository _equipmentRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateRoomRequest> _createValidator;
    private readonly IValidator<UpdateRoomRequest> _updateValidator;
    private readonly IValidator<SyncRoomEquipmentRequest> _syncEquipmentValidator;
    private readonly ILogger<RoomService> _logger;

    private readonly IImageUploadService _images;

    public RoomService(
        IRoomRepository roomRepository,
        ISportRepository sportRepository,
        IEquipmentRepository equipmentRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateRoomRequest> createValidator,
        IValidator<UpdateRoomRequest> updateValidator,
        IValidator<SyncRoomEquipmentRequest> syncEquipmentValidator,
        ILogger<RoomService> logger,
        IImageUploadService images)
    {
        _roomRepository = roomRepository;
        _sportRepository = sportRepository;
        _equipmentRepository = equipmentRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _syncEquipmentValidator = syncEquipmentValidator;
        _logger = logger;
        _images = images;
    }

    public async Task<PagedResult<RoomListItemDto>> GetListAsync(
        string? search,
        int? sportId,
        string? status,
        int? minCapacity,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount) = await _roomRepository.GetPagedAsync(
            search, sportId, status, minCapacity, safePage, safePageSize, ct);

        var dtos = items.Select(RoomListItemDto.From).ToList();
        return new PagedResult<RoomListItemDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<RoomDetailDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        Room? room = await _roomRepository.GetByIdDetailAsync(id, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {id}.");
        }

        return RoomDetailDto.From(room, _currentUser.RoleCode);
    }

    public async Task<RoomDetailDto> CreateAsync(CreateRoomRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        string trimmedName = request.Name.Trim();
        if (await _roomRepository.ExistsByNameAsync(trimmedName, excludeId: null, ct))
        {
            throw new ConflictException("Tên phòng đã tồn tại.");
        }

        List<Sport> sports = await LoadAndValidateSportsAsync(
            request.SportIds,
            existingSportIds: null,
            ct);

        DateTime now = DateTime.UtcNow;
        var room = new Room
        {
            Name = trimmedName,
            RoomType = request.RoomType.Trim(),
            Capacity = request.Capacity,
            AreaM2 = request.AreaM2,
            Location = NormalizeOptionalText(request.Location),
            Description = NormalizeOptionalText(request.Description),
            ImageUrls = NormalizeImageUrls(request.ImageUrls, []),
            Status = string.IsNullOrWhiteSpace(request.Status)
                ? ActiveStatuses.Active
                : request.Status.Trim().ToUpperInvariant(),
            CreatedAt = now,
            UpdatedAt = now
        };

        foreach (Sport sport in sports)
        {
            room.Sports.Add(sport);
        }

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            _roomRepository.Add(room);
            await _unitOfWork.SaveChangesAsync(innerCt);

            _roomRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "ROOM_CREATED",
                EntityType = "ROOM",
                EntityId = room.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(room.Name),
                NewValues = JsonSerializer.Serialize(new
                {
                    name = room.Name,
                    roomType = room.RoomType,
                    capacity = room.Capacity,
                    status = room.Status,
                    sportIds = sports.Select(s => s.Id).ToList()
                }, ScmsJsonOptions.Default),
                CreatedAt = now
            });

            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        _logger.LogInformation("Created room {RoomId} ({RoomName})", room.Id, room.Name);

        return RoomDetailDto.From(room, _currentUser.RoleCode);
    }

    public async Task<RoomDetailDto> UpdateAsync(int id, UpdateRoomRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        Room? room = await _roomRepository.GetByIdWithSportsAsync(id, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {id}.");
        }

        string trimmedName = request.Name.Trim();
        if (await _roomRepository.ExistsByNameAsync(trimmedName, excludeId: id, ct))
        {
            throw new ConflictException("Tên phòng đã tồn tại.");
        }

        // BR-14: reducing room capacity must not fall below any active class capacity or upcoming enrollment count.
        if (request.Capacity < room.Capacity)
        {
            IReadOnlyList<string> conflictClasses = await _roomRepository.GetCapacityConflictClassNamesAsync(
                id, request.Capacity, ct);

            if (conflictClasses.Count > 0)
            {
                throw new ConflictException(
                    $"Sức chứa nhỏ hơn sĩ số lớp hoặc số người đã đăng ký: {string.Join(", ", conflictClasses)}.");
            }
        }

        HashSet<int> existingSportIds = room.Sports.Select(s => s.Id).ToHashSet();
        List<Sport> sports = await LoadAndValidateSportsAsync(request.SportIds, existingSportIds, ct);

        // BR-15: cannot remove a sport from a room while OPEN/ONGOING classes of that sport still use this room.
        HashSet<int> nextSportIds = sports.Select(s => s.Id).ToHashSet();
        List<int> removedSportIds = existingSportIds.Where(sid => !nextSportIds.Contains(sid)).ToList();
        if (removedSportIds.Count > 0)
        {
            IReadOnlyList<string> sportConflicts = await _roomRepository.GetRemovedSportConflictClassNamesAsync(
                id, removedSportIds, ct);
            if (sportConflicts.Count > 0)
            {
                throw new ConflictException(
                    $"Không thể gỡ môn học khỏi phòng vì đang có lớp sử dụng: {string.Join(", ", sportConflicts)}.");
            }
        }

        string nextStatus = request.Status.Trim().ToUpperInvariant();
        if (room.Status == ActiveStatuses.Active && nextStatus == ActiveStatuses.Inactive)
        {
            IReadOnlyList<string> activeClasses = await _roomRepository.GetActiveClassNamesInRoomAsync(id, ct);
            if (activeClasses.Count > 0)
            {
                throw new ConflictException(
                    $"Không thể ngừng hoạt động phòng vì đang có lớp hoặc buổi học sắp tới sử dụng: {string.Join(", ", activeClasses)}.");
            }
        }

        var oldValues = new
        {
            name = room.Name,
            roomType = room.RoomType,
            capacity = room.Capacity,
            status = room.Status,
            sportIds = existingSportIds.OrderBy(sid => sid).ToList()
        };

        room.Name = trimmedName;
        room.RoomType = request.RoomType.Trim();
        room.Capacity = request.Capacity;
        room.AreaM2 = request.AreaM2;
        room.Location = NormalizeOptionalText(request.Location);
        room.Description = NormalizeOptionalText(request.Description);
        room.ImageUrls = NormalizeImageUrls(request.ImageUrls, room.ImageUrls ?? []);
        room.Status = request.Status.Trim().ToUpperInvariant();

        room.Sports.Clear();
        foreach (Sport sport in sports)
        {
            room.Sports.Add(sport);
        }

        _roomRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "ROOM_UPDATED",
            EntityType = "ROOM",
            EntityId = room.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(room.Name),
            OldValues = JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new
            {
                name = room.Name,
                roomType = room.RoomType,
                capacity = room.Capacity,
                status = room.Status,
                sportIds = nextSportIds.OrderBy(sid => sid).ToList()
            }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated room {RoomId} ({RoomName})", room.Id, room.Name);

        Room? refreshed = await _roomRepository.GetByIdDetailAsync(id, ct);
        return RoomDetailDto.From(refreshed ?? room, _currentUser.RoleCode);
    }

    public async Task<IReadOnlyList<RoomEquipmentItemDto>> SyncEquipmentAsync(
        int roomId,
        SyncRoomEquipmentRequest request,
        CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_syncEquipmentValidator, request, ct);

        Room? room = await _roomRepository.GetByIdWithEquipmentsAsync(roomId, ct);
        if (room == null)
        {
            throw new NotFoundException($"Không tìm thấy phòng với mã {roomId}.");
        }

        List<int> requestedIds = request.Items.Select(i => i.EquipmentId).ToList();
        if (requestedIds.Count > 0)
        {
            HashSet<int> existingIds = await _equipmentRepository.GetExistingIdsAsync(requestedIds, ct);
            List<int> missingIds = requestedIds.Where(id => !existingIds.Contains(id)).ToList();
            if (missingIds.Count > 0)
            {
                throw new NotFoundException($"Không tìm thấy thiết bị với mã: {string.Join(", ", missingIds)}.");
            }
        }

        Dictionary<int, RoomEquipmentInput> incomingById = request.Items.ToDictionary(i => i.EquipmentId);

        // Remove room equipment entries omitted from the incoming list.
        List<RoomEquipment> toRemove = room.RoomEquipments
            .Where(re => !incomingById.ContainsKey(re.EquipmentId))
            .ToList();

        foreach (RoomEquipment item in toRemove)
        {
            room.RoomEquipments.Remove(item);
        }

        // Update existing entries and add new ones.
        Dictionary<int, RoomEquipment> currentById = room.RoomEquipments.ToDictionary(re => re.EquipmentId);
        foreach (RoomEquipmentInput input in request.Items)
        {
            if (currentById.TryGetValue(input.EquipmentId, out RoomEquipment? existing))
            {
                existing.TotalQty = input.TotalQty;
                existing.BrokenQty = input.BrokenQty;
            }
            else
            {
                room.RoomEquipments.Add(new RoomEquipment
                {
                    RoomId = roomId,
                    EquipmentId = input.EquipmentId,
                    TotalQty = input.TotalQty,
                    BrokenQty = input.BrokenQty
                });
            }
        }

        _roomRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "ROOM_EQUIPMENT_SYNCED",
            EntityType = "ROOM",
            EntityId = roomId.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(room.Name),
            NewValues = JsonSerializer.Serialize(new
            {
                items = request.Items.Select(i => new { equipmentId = i.EquipmentId, totalQty = i.TotalQty, brokenQty = i.BrokenQty }).ToList()
            }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation(
            "Synced {Count} equipment items for room {RoomId}",
            request.Items.Count,
            roomId);

        Room? refreshed = await _roomRepository.GetByIdDetailAsync(roomId, ct);
        if (refreshed == null)
        {
            return [];
        }

        return refreshed.RoomEquipments
            .OrderBy(re => re.Equipment.Name)
            .Select(RoomEquipmentItemDto.From)
            .ToList();
    }

    private async Task<List<Sport>> LoadAndValidateSportsAsync(
        IReadOnlyCollection<int> requestedSportIds,
        HashSet<int>? existingSportIds,
        CancellationToken ct)
    {
        List<int> distinctIds = requestedSportIds.Distinct().ToList();
        List<Sport> sports = await _sportRepository.GetTrackedByIdsAsync(distinctIds, ct);

        HashSet<int> foundIds = sports.Select(s => s.Id).ToHashSet();
        List<int> missingIds = distinctIds.Where(id => !foundIds.Contains(id)).ToList();
        if (missingIds.Count > 0)
        {
            throw new NotFoundException($"Không tìm thấy môn học với mã: {string.Join(", ", missingIds)}.");
        }

        // UC20/UC21: newly assigned sports must be ACTIVE; sports already attached to a room
        // before being deactivated are preserved when updating other room fields.
        List<string> inactiveAdded = sports
            .Where(s => s.Status != ActiveStatuses.Active &&
                        (existingSportIds == null || !existingSportIds.Contains(s.Id)))
            .Select(s => s.Name)
            .ToList();

        if (inactiveAdded.Count > 0)
        {
            throw new BusinessException(
                $"Không thể gắn môn học đã ngừng sử dụng cho phòng: {string.Join(", ", inactiveAdded)}.");
        }

        return sports;
    }

    private static string? NormalizeOptionalText(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private List<string>? NormalizeImageUrls(List<string>? imageUrls, IReadOnlyCollection<string> existingUrls)
    {
        if (imageUrls == null)
        {
            return null;
        }

        List<string> cleaned = imageUrls
            .Where(url => !string.IsNullOrWhiteSpace(url))
            .Select(url => url.Trim())
            .ToList();

        // Keep existing room photos when editing legacy rooms.
        foreach (string url in cleaned)
        {
            if (!existingUrls.Contains(url) && (!Regex.IsMatch(url, @"\A/uploads/rooms/[0-9a-f]{32}\.(jpg|png|webp)\z") ||
                !_images.RoomImageExists(url)))
            {
                throw new BusinessException("Ảnh phòng không hợp lệ. Vui lòng chọn ảnh từ máy và tải lên lại.");
            }
        }

        return cleaned.Count == 0 ? null : cleaned;
    }
}
