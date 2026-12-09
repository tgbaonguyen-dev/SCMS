using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Order
{
    public int Id { get; set; }

    public string OrderCode { get; set; } = null!;

    public int MemberId { get; set; }

    public string OrderType { get; set; } = null!;

    public int? MembershipId { get; set; }

    public int? EnrollmentId { get; set; }

    public int? SourceEnrollmentId { get; set; }

    public int? SourceOrderId { get; set; }

    public long Amount { get; set; }

    public string Status { get; set; } = null!;

    public DateTime ExpiresAt { get; set; }

    public DateTime? PaidAt { get; set; }

    public DateTime? ReconciledAt { get; set; }

    public DateTime? QrCreatedAt { get; set; }

    public int? QrIssuedBy { get; set; }

    public DateTime? QrBlockedAt { get; set; }

    public bool QrCancelPending { get; set; }

    public string? ProviderRef { get; set; }

    public string? QrContent { get; set; }

    public string? ReviewReason { get; set; }

    public string? Resolution { get; set; }

    public int? ResolvedBy { get; set; }

    public DateTime? ResolvedAt { get; set; }

    public string? ResolutionNote { get; set; }

    public int? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual User? CreatedByNavigation { get; set; }

    public virtual Enrollment? Enrollment { get; set; }

    public virtual ICollection<Order> InverseSourceOrder { get; set; } = new List<Order>();

    public virtual ICollection<Invoice> Invoices { get; set; } = new List<Invoice>();

    public virtual User Member { get; set; } = null!;

    public virtual Membership? Membership { get; set; }

    public virtual ICollection<Payment> Payments { get; set; } = new List<Payment>();

    public virtual ICollection<RefundRecord> RefundRecords { get; set; } = new List<RefundRecord>();

    public virtual User? ResolvedByNavigation { get; set; }

    public virtual Enrollment? SourceEnrollment { get; set; }

    public virtual Order? SourceOrder { get; set; }
}
