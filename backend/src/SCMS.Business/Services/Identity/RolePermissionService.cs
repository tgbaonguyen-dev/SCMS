using System.Text.Json;
using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Data.Common;
using SCMS.Data.Repositories.Identity;
using SCMS.Domain.Entities;

namespace SCMS.Business.Services.Identity;

public class RolePermissionService
{
    private readonly RolePermissionRepository _repository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ICurrentUserAccessor _user;
    private readonly IPermissionChecker? _permissionChecker;

    public RolePermissionService(
        RolePermissionRepository repository,
        IUnitOfWork unitOfWork,
        ICurrentUserAccessor user,
        IPermissionChecker? permissionChecker = null)
    {
        _repository = repository;
        _unitOfWork = unitOfWork;
        _user = user;
        _permissionChecker = permissionChecker;
    }

    public async Task<List<PermissionMatrixRow>> GetMatrixAsync(CancellationToken ct)
    {
        var rows = await _repository.GetMatrixAsync(ct);
        return rows.GroupBy(row => row.PermissionId).Select(group =>
        {
            var permission = group.First().Permission;
            var cells = group.ToDictionary(row => row.Role.Code,
                row => new PermissionCell(row.IsEnabled, row.IsCore, row.IsDefault));
            string name = permission.Code == "enrollment.cancel"
                ? "Chọn hoàn tiền hộ khi trung tâm đã hủy lớp"
                : permission.Name;
            return new PermissionMatrixRow(permission.Id, permission.Code, name,
                permission.GroupName, permission.ParentId, cells);
        }).ToList();
    }

    public Task<RolePermissionResult> UpdateAsync(string roleCode, UpdateRolePermissionsRequest request, CancellationToken ct)
    {
        if (request.EnabledPermissionCodes == null)
            throw new ValidationException("Thiếu danh sách quyền.");
        return SaveAsync(roleCode, request.EnabledPermissionCodes, ct);
    }

    public Task<RolePermissionResult> ResetAsync(string roleCode, CancellationToken ct)
        => SaveAsync(roleCode, null, ct);

    private async Task<RolePermissionResult> SaveAsync(string roleCode, string[]? requested, CancellationToken ct)
    {
        if (roleCode != RoleCodes.Coach && roleCode != RoleCodes.Receptionist)
            throw new ValidationException("Chỉ có thể cập nhật quyền của Huấn luyện viên hoặc Lễ tân.");

        bool changed = false;
        await _unitOfWork.ExecuteInTransactionAsync(async token =>
        {
            await _unitOfWork.AcquireAdvisoryLockAsync($"permissions/{roleCode}", token);
            var rows = await _repository.GetForUpdateAsync(roleCode, token);
            if (rows.Count == 0)
                throw new ValidationException("Vai trò chưa có danh mục quyền.");

            var enabled = requested == null
                ? rows.Where(row => row.IsDefault).Select(row => row.Permission.Code).ToHashSet()
                : requested.ToHashSet();
            if (enabled.Except(rows.Select(row => row.Permission.Code)).Any())
                throw new ValidationException("Danh sách chứa quyền ngoài phạm vi của vai trò.");

            var byId = rows.ToDictionary(row => row.PermissionId);
            foreach (var row in rows)
            {
                if (row.IsCore && !enabled.Contains(row.Permission.Code))
                    throw new ValidationException("Không thể tắt quyền lõi.");
                if (enabled.Contains(row.Permission.Code) && row.Permission.ParentId is short parentId &&
                    (!byId.TryGetValue(parentId, out var parent) || !enabled.Contains(parent.Permission.Code)))
                    throw new ValidationException("Phải bật quyền cha khi bật quyền phụ thuộc.");
            }

            var previous = rows.Where(row => row.IsEnabled).Select(row => row.Permission.Code).ToArray();
            if (enabled.SetEquals(previous))
                return;

            foreach (var row in rows)
            {
                bool value = enabled.Contains(row.Permission.Code);
                if (row.IsEnabled == value)
                    continue;
                row.IsEnabled = value;
                row.UpdatedBy = _user.UserId;
                row.UpdatedAt = DateTime.UtcNow;
            }

            _repository.AddAudit(new AuditLog
            {
                ActorId = _user.UserId,
                Action = "UPDATE_ROLE_PERMISSIONS",
                EntityType = "role_permissions",
                EntityId = rows[0].RoleId.ToString(),
                EntityCode = roleCode,
                OldValues = JsonSerializer.Serialize(previous),
                NewValues = JsonSerializer.Serialize(rows.Where(row => row.IsEnabled).Select(row => row.Permission.Code)),
                CreatedAt = DateTime.UtcNow
            });
            await _unitOfWork.SaveChangesAsync(token);
            changed = true;
        }, ct);

        if (changed)
        {
            _permissionChecker?.InvalidateRole(roleCode);
        }

        return new RolePermissionResult(changed, changed ? "Đã cập nhật phân quyền." : "Không có thay đổi để lưu.");
    }
}
