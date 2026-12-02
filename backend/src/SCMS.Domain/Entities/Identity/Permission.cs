using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Permission
{
    public short Id { get; set; }

    public string Code { get; set; } = null!;

    public string Name { get; set; } = null!;

    public string GroupName { get; set; } = null!;

    public short? ParentId { get; set; }

    public virtual ICollection<Permission> InverseParent { get; set; } = new List<Permission>();

    public virtual Permission? Parent { get; set; }

    public virtual ICollection<RolePermission> RolePermissions { get; set; } = new List<RolePermission>();
}
