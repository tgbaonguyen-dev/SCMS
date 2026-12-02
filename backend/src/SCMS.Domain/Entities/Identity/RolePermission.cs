using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class RolePermission
{
    public short RoleId { get; set; }

    public short PermissionId { get; set; }

    public bool IsCore { get; set; }

    public bool IsDefault { get; set; }

    public bool IsEnabled { get; set; }

    public int? UpdatedBy { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual Permission Permission { get; set; } = null!;

    public virtual Role Role { get; set; } = null!;

    public virtual User? UpdatedByNavigation { get; set; }
}
