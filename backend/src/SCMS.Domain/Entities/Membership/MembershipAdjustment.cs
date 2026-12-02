using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class MembershipAdjustment
{
    public int Id { get; set; }

    public int MembershipId { get; set; }

    public short Days { get; set; }

    public string Reason { get; set; } = null!;

    public int AdjustedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User AdjustedByNavigation { get; set; } = null!;

    public virtual Membership Membership { get; set; } = null!;
}
