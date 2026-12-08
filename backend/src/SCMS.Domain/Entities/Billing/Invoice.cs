using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Invoice
{
    public int Id { get; set; }

    public string ReceiptNo { get; set; } = null!;

    public string Kind { get; set; } = null!;

    public int OrderId { get; set; }

    public int? PaymentId { get; set; }

    public int? OriginalId { get; set; }

    public string PayerName { get; set; } = null!;

    public string Content { get; set; } = null!;

    public long Amount { get; set; }

    public string? Reason { get; set; }

    public int? IssuedBy { get; set; }

    public DateTime IssuedAt { get; set; }

    public virtual ICollection<Invoice> InverseOriginal { get; set; } = new List<Invoice>();

    public virtual User? IssuedByNavigation { get; set; }

    public virtual Order Order { get; set; } = null!;

    public virtual Invoice? Original { get; set; }

    public virtual Payment? Payment { get; set; }
}
