using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class MembershipPlan
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public long Price { get; set; }

    public short DurationDays { get; set; }

    public string? Description { get; set; }

    public bool IsOnSale { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public virtual ICollection<Membership> Memberships { get; set; } = new List<Membership>();
}
