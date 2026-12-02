using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class CoachMessage
{
    public int Id { get; set; }

    public int ClassId { get; set; }

    public int CoachId { get; set; }

    public bool IsClassWide { get; set; }

    public string Title { get; set; } = null!;

    public string Content { get; set; } = null!;

    public bool IsHomework { get; set; }

    public DateOnly? DueDate { get; set; }

    public bool SendEmail { get; set; }

    public DateTime SentAt { get; set; }

    public virtual Class Class { get; set; } = null!;

    public virtual User Coach { get; set; } = null!;

    public virtual ICollection<CoachMessageRecipient> CoachMessageRecipients { get; set; } = new List<CoachMessageRecipient>();
}
