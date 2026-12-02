using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Enrollment
{
    public int Id { get; set; }

    public int ClassId { get; set; }

    public int MemberId { get; set; }

    public string Status { get; set; } = null!;

    public DateTime? EnrolledAt { get; set; }

    public DateTime? CancelledAt { get; set; }

    public DateTime? ChoiceDeadline { get; set; }

    public int? TransferredToId { get; set; }

    public int? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual Class Class { get; set; } = null!;

    public virtual User? CreatedByNavigation { get; set; }

    public virtual Enrollment? InverseTransferredTo { get; set; }

    public virtual User Member { get; set; } = null!;

    public virtual ICollection<Order> OrderEnrollments { get; set; } = new List<Order>();

    public virtual ICollection<Order> OrderSourceEnrollments { get; set; } = new List<Order>();

    public virtual ICollection<RefundRecord> RefundRecords { get; set; } = new List<RefundRecord>();

    public virtual Enrollment? TransferredTo { get; set; }
}
