using System.Globalization;
using System.Text.Json;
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

namespace SCMS.Business.Services.Catalog.Equipments;

public class EquipmentService : IEquipmentService
{
    private readonly IEquipmentRepository _equipmentRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _currentUser;
    private readonly IValidator<CreateEquipmentRequest> _createValidator;
    private readonly IValidator<UpdateEquipmentRequest> _updateValidator;
    private readonly ILogger<EquipmentService> _logger;

    public EquipmentService(
        IEquipmentRepository equipmentRepository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor currentUser,
        IValidator<CreateEquipmentRequest> createValidator,
        IValidator<UpdateEquipmentRequest> updateValidator,
        ILogger<EquipmentService> logger)
    {
        _equipmentRepository = equipmentRepository;
        _unitOfWork = unitOfWork;
        _currentUser = currentUser;
        _createValidator = createValidator;
        _updateValidator = updateValidator;
        _logger = logger;
    }

    public async Task<PagedResult<EquipmentDto>> GetListAsync(
        string? search,
        string? category,
        int? page,
        int? pageSize,
        CancellationToken ct = default)
    {
        var (safePage, safePageSize) = PaginationParams.Normalize(page, pageSize);

        var (items, totalCount) = await _equipmentRepository.GetPagedAsync(
            search, category, safePage, safePageSize, ct);

        var dtos = items.Select(EquipmentDto.From).ToList();
        return new PagedResult<EquipmentDto>(dtos, safePage, safePageSize, totalCount);
    }

    public async Task<EquipmentDto> GetByIdAsync(int id, CancellationToken ct = default)
    {
        Equipment? equipment = await _equipmentRepository.GetByIdReadOnlyAsync(id, ct);
        if (equipment == null)
        {
            throw new NotFoundException($"Không tìm thấy thiết bị với mã {id}.");
        }

        return EquipmentDto.From(equipment);
    }

    public async Task<EquipmentDto> CreateAsync(CreateEquipmentRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_createValidator, request, ct);

        string trimmedName = request.Name.Trim();
        if (await _equipmentRepository.ExistsByNameAsync(trimmedName, excludeId: null, ct))
        {
            throw new ConflictException("Tên thiết bị đã tồn tại.");
        }

        DateTime now = DateTime.UtcNow;
        var equipment = new Equipment
        {
            Name = trimmedName,
            GroupName = request.Category.Trim(),
            Unit = request.Unit.Trim(),
            CreatedAt = now,
            UpdatedAt = now
        };

        await _unitOfWork.ExecuteInTransactionAsync(async innerCt =>
        {
            _equipmentRepository.Add(equipment);
            await _unitOfWork.SaveChangesAsync(innerCt);

            _equipmentRepository.AddAuditLog(new AuditLog
            {
                ActorId = _currentUser.UserId,
                Action = "EQUIPMENT_CREATED",
                EntityType = "EQUIPMENT",
                EntityId = equipment.Id.ToString(CultureInfo.InvariantCulture),
                EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(equipment.Name),
                NewValues = JsonSerializer.Serialize(new { name = equipment.Name, category = equipment.GroupName, unit = equipment.Unit }, ScmsJsonOptions.Default),
                CreatedAt = now
            });
            await _unitOfWork.SaveChangesAsync(innerCt);
        }, ct);

        _logger.LogInformation("Created equipment {EquipmentId} ({EquipmentName})", equipment.Id, equipment.Name);

        return EquipmentDto.From(equipment);
    }

    public async Task<EquipmentDto> UpdateAsync(int id, UpdateEquipmentRequest request, CancellationToken ct = default)
    {
        await ValidationHelper.ValidateAndThrowAsync(_updateValidator, request, ct);

        Equipment? equipment = await _equipmentRepository.GetByIdAsync(id, ct);
        if (equipment == null)
        {
            throw new NotFoundException($"Không tìm thấy thiết bị với mã {id}.");
        }

        string trimmedName = request.Name.Trim();
        if (await _equipmentRepository.ExistsByNameAsync(trimmedName, excludeId: id, ct))
        {
            throw new ConflictException("Tên thiết bị đã tồn tại.");
        }

        var oldValues = new { name = equipment.Name, category = equipment.GroupName, unit = equipment.Unit };
        equipment.Name = trimmedName;
        equipment.GroupName = request.Category.Trim();
        equipment.Unit = request.Unit.Trim();

        _equipmentRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "EQUIPMENT_UPDATED",
            EntityType = "EQUIPMENT",
            EntityId = equipment.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(equipment.Name),
            OldValues = JsonSerializer.Serialize(oldValues, ScmsJsonOptions.Default),
            NewValues = JsonSerializer.Serialize(new { name = equipment.Name, category = equipment.GroupName, unit = equipment.Unit }, ScmsJsonOptions.Default),
            CreatedAt = DateTime.UtcNow
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Updated equipment {EquipmentId} ({EquipmentName})", equipment.Id, equipment.Name);

        return EquipmentDto.From(equipment);
    }

    public async Task DeleteAsync(int id, CancellationToken ct = default)
    {
        Equipment? equipment = await _equipmentRepository.GetByIdAsync(id, ct);
        if (equipment == null)
        {
            throw new NotFoundException($"Không tìm thấy thiết bị với mã {id}.");
        }

        // Prevent deleting equipment that is still assigned to a room or referenced by a support ticket.
        if (await _equipmentRepository.IsAssignedToAnyRoomAsync(id, ct))
        {
            throw new ConflictException("Thiết bị đang được gán trong phòng tập, không thể xóa. Vui lòng gỡ khỏi phòng trước.");
        }

        if (await _equipmentRepository.HasSupportTicketsAsync(id, ct))
        {
            throw new ConflictException("Thiết bị đã có phiếu báo hỏng liên quan, không thể xóa.");
        }

        DateTime now = DateTime.UtcNow;
        equipment.DeletedAt = now;

        _equipmentRepository.AddAuditLog(new AuditLog
        {
            ActorId = _currentUser.UserId,
            Action = "EQUIPMENT_DELETED",
            EntityType = "EQUIPMENT",
            EntityId = equipment.Id.ToString(CultureInfo.InvariantCulture),
            EntityCode = SCMS.Business.Common.AuditCodeHelper.Trim50(equipment.Name),
            OldValues = JsonSerializer.Serialize(new { name = equipment.Name, category = equipment.GroupName, unit = equipment.Unit }, ScmsJsonOptions.Default),
            CreatedAt = now
        });

        await _unitOfWork.SaveChangesAsync(ct);

        _logger.LogInformation("Soft-deleted equipment {EquipmentId} ({EquipmentName})", equipment.Id, equipment.Name);
    }
}
