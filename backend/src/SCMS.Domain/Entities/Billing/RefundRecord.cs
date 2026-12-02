using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class RefundRecord
{
    public int Id { get; set; }

    public int? OrderId { get; set; }

    public int? EnrollmentId { get; set; }

    public int? PaymentId { get; set; }

    public long Amount { get; set; }

    public DateOnly TransferDate { get; set; }

    public string ReferenceCode { get; set; } = null!;

    public string? Note { get; set; }

    public int RecordedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual Enrollment? Enrollment { get; set; }

    public virtual Order? Order { get; set; }

    public virtual Payment? Payment { get; set; }

    public virtual User RecordedByNavigation { get; set; } = null!;
}
