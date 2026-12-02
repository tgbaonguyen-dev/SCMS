using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class OtpCode
{
    public long Id { get; set; }

    public string Phone { get; set; } = null!;

    public string Purpose { get; set; } = null!;

    public int? UserId { get; set; }

    public string CodeHash { get; set; } = null!;

    public DateTime ExpiresAt { get; set; }

    public short AttemptCount { get; set; }

    public DateTime? VerifiedAt { get; set; }

    public DateTime? ConsumedAt { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User? User { get; set; }
}
