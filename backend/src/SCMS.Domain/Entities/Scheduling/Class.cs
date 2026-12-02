using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class Class
{
    public int Id { get; set; }

    public int CourseId { get; set; }

    public string Name { get; set; } = null!;

    public int CoachId { get; set; }

    public int RoomId { get; set; }

    public short Capacity { get; set; }

    public long Price { get; set; }

    public DateOnly StartDate { get; set; }

    public DateOnly EndDate { get; set; }

    public List<short> DaysOfWeek { get; set; } = null!;

    public TimeOnly StartTime { get; set; }

    public TimeOnly EndTime { get; set; }

    public string Status { get; set; } = null!;

    public string? CancelReason { get; set; }

    public bool IsEmergency { get; set; }

    public DateTime? CancelledAt { get; set; }

    public DateTime? FinishedAt { get; set; }

    public DateTime? ReviewInviteSentAt { get; set; }

    public DateTime? LowEnrollmentAlertedAt { get; set; }

    public DateTime? LowEnrollmentDismissedAt { get; set; }

    public int CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public DateTime? DeletedAt { get; set; }

    public virtual ICollection<AiRecommendation> AiRecommendations { get; set; } = new List<AiRecommendation>();

    public virtual ICollection<ClassReview> ClassReviews { get; set; } = new List<ClassReview>();

    public virtual User Coach { get; set; } = null!;

    public virtual ICollection<CoachMessage> CoachMessages { get; set; } = new List<CoachMessage>();

    public virtual Course Course { get; set; } = null!;

    public virtual User CreatedByNavigation { get; set; } = null!;

    public virtual ICollection<Enrollment> Enrollments { get; set; } = new List<Enrollment>();

    public virtual ICollection<ProgressNote> ProgressNotes { get; set; } = new List<ProgressNote>();

    public virtual Room Room { get; set; } = null!;

    public virtual ICollection<Session> Sessions { get; set; } = new List<Session>();

    public virtual ICollection<TrainingPlan> TrainingPlans { get; set; } = new List<TrainingPlan>();
}
