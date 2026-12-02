using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Payment
{
    public int Id { get; set; }

    public int OrderId { get; set; }

    public string Method { get; set; } = null!;

    public long Amount { get; set; }

    public string? ProviderTxnId { get; set; }

    public DateTime ReceivedAt { get; set; }

    public long? CashReceived { get; set; }

    public int? CollectedBy { get; set; }

    public string? Note { get; set; }

    public bool IsDuplicate { get; set; }

    public int? DuplicateResolvedBy { get; set; }

    public DateTime? DuplicateResolvedAt { get; set; }

    public string? RawPayload { get; set; }

    public virtual User? CollectedByNavigation { get; set; }

    public virtual User? DuplicateResolvedByNavigation { get; set; }

    public virtual ICollection<Invoice> Invoices { get; set; } = new List<Invoice>();

    public virtual Order Order { get; set; } = null!;

    public virtual ICollection<RefundRecord> RefundRecords { get; set; } = new List<RefundRecord>();
}
