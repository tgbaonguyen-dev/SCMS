using System;
using System.Collections.Generic;
using SCMS.Domain.Enums;

namespace SCMS.Domain.Entities;

public partial class Session
{
    public int Id { get; set; }

    public int ClassId { get; set; }

    public string SessionType { get; set; } = SessionTypes.Regular;

    public int? MakeupForSessionId { get; set; }

    public short SeqNo { get; set; }

    public DateTime StartsAt { get; set; }

    public DateTime EndsAt { get; set; }

    public int RoomId { get; set; }

    public int CoachId { get; set; }

    public bool IsSubstitute { get; set; }

    public string Status { get; set; } = null!;

    public string? CancelReason { get; set; }

    public bool IsEmergency { get; set; }

    public DateTime? ReminderSentAt { get; set; }

    public DateTime? AttendanceLockedAt { get; set; }

    public virtual ICollection<Attendance> Attendances { get; set; } = new List<Attendance>();

    public virtual Class Class { get; set; } = null!;

    public virtual User Coach { get; set; } = null!;

    public virtual Room Room { get; set; } = null!;

    public virtual ICollection<SessionResult> SessionResults { get; set; } = new List<SessionResult>();
}
