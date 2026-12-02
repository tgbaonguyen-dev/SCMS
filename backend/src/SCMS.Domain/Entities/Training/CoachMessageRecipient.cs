using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class CoachMessageRecipient
{
    public int MessageId { get; set; }

    public int MemberId { get; set; }

    public DateTime? SeenAt { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual CoachMessage Message { get; set; } = null!;
}
