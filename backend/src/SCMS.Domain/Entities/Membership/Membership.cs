using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Membership
{
    public int Id { get; set; }

    public int MemberId { get; set; }

    public int PlanId { get; set; }

    public short DurationDays { get; set; }

    public DateOnly StartDate { get; set; }

    public DateOnly EndDate { get; set; }

    public long Price { get; set; }

    public string Status { get; set; } = null!;

    public DateTime? ExpiryRemindedAt { get; set; }

    public int? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual User? CreatedByNavigation { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual ICollection<MembershipAdjustment> MembershipAdjustments { get; set; } = new List<MembershipAdjustment>();

    public virtual ICollection<Order> Orders { get; set; } = new List<Order>();

    public virtual MembershipPlan Plan { get; set; } = null!;
}
