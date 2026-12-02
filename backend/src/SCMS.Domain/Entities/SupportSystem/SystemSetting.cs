using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class SystemSetting
{
    public string Key { get; set; } = null!;

    public string GroupName { get; set; } = null!;

    public string Value { get; set; } = null!;

    public string DefaultValue { get; set; } = null!;

    public string ValueType { get; set; } = null!;

    public string? Unit { get; set; }

    public string? Description { get; set; }

    public int? UpdatedBy { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual User? UpdatedByNavigation { get; set; }
}
