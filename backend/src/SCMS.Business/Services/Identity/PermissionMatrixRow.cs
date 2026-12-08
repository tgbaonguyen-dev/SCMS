namespace SCMS.Business.Services.Identity;

public record PermissionMatrixRow(short Id, string Code, string Name, string Group, short? ParentId,
    Dictionary<string, PermissionCell> Roles);

public record PermissionCell(bool Enabled, bool IsCore, bool IsDefault);

public record UpdateRolePermissionsRequest(string[] EnabledPermissionCodes);

public record RolePermissionResult(bool Changed, string Message);
