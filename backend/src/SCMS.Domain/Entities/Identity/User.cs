using System;
using System.Collections.Generic;

namespace SCMS.Domain.Entities;

public partial class User
{
    public virtual ICollection<Sport> TeachingSports { get; set; } = new List<Sport>();

    public int Id { get; set; }

    public string Email { get; set; } = null!;

    public string? PasswordHash { get; set; }

    public string FullName { get; set; } = null!;

    public string? Phone { get; set; }

    public short RoleId { get; set; }

    public string Status { get; set; } = null!;

    public bool MustChangePassword { get; set; }

    public short FailedLoginCount { get; set; }

    public DateTime? LoginLockedUntil { get; set; }

    public string? LockReason { get; set; }

    public DateTime? LastLoginAt { get; set; }

    public int? CreatedBy { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    public virtual ICollection<AiRecommendation> AiRecommendationCoaches { get; set; } = new List<AiRecommendation>();

    public virtual ICollection<AiRecommendation> AiRecommendationMembers { get; set; } = new List<AiRecommendation>();

    public virtual ICollection<Attendance> AttendanceMembers { get; set; } = new List<Attendance>();

    public virtual ICollection<Attendance> AttendanceRecordedByNavigations { get; set; } = new List<Attendance>();

    public virtual ICollection<AuditLog> AuditLogs { get; set; } = new List<AuditLog>();

    public virtual ICollection<BodyMeasurement> BodyMeasurementMembers { get; set; } = new List<BodyMeasurement>();

    public virtual ICollection<BodyMeasurement> BodyMeasurementRecordedByNavigations { get; set; } = new List<BodyMeasurement>();

    public virtual ICollection<CheckIn> CheckInMembers { get; set; } = new List<CheckIn>();

    public virtual ICollection<CheckIn> CheckInRecordedByNavigations { get; set; } = new List<CheckIn>();

    public virtual ICollection<Class> ClassCoaches { get; set; } = new List<Class>();

    public virtual ICollection<Class> ClassCreatedByNavigations { get; set; } = new List<Class>();

    public virtual ICollection<ClassReview> ClassReviewCoaches { get; set; } = new List<ClassReview>();

    public virtual ICollection<ClassReview> ClassReviewMembers { get; set; } = new List<ClassReview>();

    public virtual ICollection<CoachMessageRecipient> CoachMessageRecipients { get; set; } = new List<CoachMessageRecipient>();

    public virtual ICollection<CoachMessage> CoachMessages { get; set; } = new List<CoachMessage>();

    public virtual CoachProfile? CoachProfile { get; set; }

    public virtual User? CreatedByNavigation { get; set; }

    public virtual ICollection<Enrollment> EnrollmentCreatedByNavigations { get; set; } = new List<Enrollment>();

    public virtual ICollection<Enrollment> EnrollmentMembers { get; set; } = new List<Enrollment>();

    public virtual ICollection<HolidayClosure> HolidayClosures { get; set; } = new List<HolidayClosure>();

    public virtual ICollection<User> InverseCreatedByNavigation { get; set; } = new List<User>();

    public virtual ICollection<Invoice> Invoices { get; set; } = new List<Invoice>();

    public virtual MemberProfile? MemberProfile { get; set; }

    public virtual ICollection<MembershipAdjustment> MembershipAdjustments { get; set; } = new List<MembershipAdjustment>();

    public virtual ICollection<Membership> MembershipCreatedByNavigations { get; set; } = new List<Membership>();

    public virtual ICollection<Membership> MembershipMembers { get; set; } = new List<Membership>();

    public virtual ICollection<Notification> Notifications { get; set; } = new List<Notification>();

    public virtual ICollection<Order> OrderCreatedByNavigations { get; set; } = new List<Order>();

    public virtual ICollection<Order> OrderMembers { get; set; } = new List<Order>();

    public virtual ICollection<Order> OrderResolvedByNavigations { get; set; } = new List<Order>();

    public virtual ICollection<OtpCode> OtpCodes { get; set; } = new List<OtpCode>();

    public virtual ICollection<Payment> PaymentCollectedByNavigations { get; set; } = new List<Payment>();

    public virtual ICollection<Payment> PaymentDuplicateResolvedByNavigations { get; set; } = new List<Payment>();

    public virtual ICollection<ProgressNote> ProgressNoteCoaches { get; set; } = new List<ProgressNote>();

    public virtual ICollection<ProgressNote> ProgressNoteMembers { get; set; } = new List<ProgressNote>();

    public virtual ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();

    public virtual ICollection<RefundRecord> RefundRecords { get; set; } = new List<RefundRecord>();

    public virtual Role Role { get; set; } = null!;

    public virtual ICollection<RolePermission> RolePermissions { get; set; } = new List<RolePermission>();

    public virtual ICollection<RoomClosure> RoomClosures { get; set; } = new List<RoomClosure>();

    public virtual ICollection<SessionResult> SessionResultMembers { get; set; } = new List<SessionResult>();

    public virtual ICollection<SessionResult> SessionResultRecordedByNavigations { get; set; } = new List<SessionResult>();

    public virtual ICollection<Session> Sessions { get; set; } = new List<Session>();

    public virtual ICollection<SupportTicket> SupportTicketCreatedByNavigations { get; set; } = new List<SupportTicket>();

    public virtual ICollection<SupportTicket> SupportTicketOwners { get; set; } = new List<SupportTicket>();

    public virtual ICollection<SupportTicketReply> SupportTicketReplies { get; set; } = new List<SupportTicketReply>();

    public virtual ICollection<SystemSetting> SystemSettings { get; set; } = new List<SystemSetting>();

    public virtual ICollection<TrainingPlan> TrainingPlanCreatedByNavigations { get; set; } = new List<TrainingPlan>();

    public virtual ICollection<TrainingPlan> TrainingPlanMembers { get; set; } = new List<TrainingPlan>();

    public virtual ICollection<TrainingPlanVersion> TrainingPlanVersions { get; set; } = new List<TrainingPlanVersion>();
}
