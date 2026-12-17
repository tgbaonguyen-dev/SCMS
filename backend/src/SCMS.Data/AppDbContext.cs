using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;
using SCMS.Data.Common;
using SCMS.Domain.Entities;

namespace SCMS.Data;

public partial class AppDbContext : DbContext, IUnitOfWork
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<AiRecommendation> AiRecommendations { get; set; }

    public virtual DbSet<Attendance> Attendances { get; set; }

    public virtual DbSet<AuditLog> AuditLogs { get; set; }

    public virtual DbSet<BodyMeasurement> BodyMeasurements { get; set; }

    public virtual DbSet<CheckIn> CheckIns { get; set; }

    public virtual DbSet<Class> Classes { get; set; }

    public virtual DbSet<ClassReview> ClassReviews { get; set; }

    public virtual DbSet<CoachMessage> CoachMessages { get; set; }

    public virtual DbSet<CoachMessageRecipient> CoachMessageRecipients { get; set; }

    public virtual DbSet<CoachProfile> CoachProfiles { get; set; }

    public virtual DbSet<Course> Courses { get; set; }

    public virtual DbSet<Enrollment> Enrollments { get; set; }

    public virtual DbSet<Equipment> Equipment { get; set; }

    public virtual DbSet<HolidayClosure> HolidayClosures { get; set; }

    public virtual DbSet<Invoice> Invoices { get; set; }

    public virtual DbSet<MemberProfile> MemberProfiles { get; set; }

    public virtual DbSet<Membership> Memberships { get; set; }

    public virtual DbSet<MembershipAdjustment> MembershipAdjustments { get; set; }

    public virtual DbSet<MembershipPlan> MembershipPlans { get; set; }

    public virtual DbSet<Notification> Notifications { get; set; }

    public virtual DbSet<Order> Orders { get; set; }

    public virtual DbSet<OtpCode> OtpCodes { get; set; }

    public virtual DbSet<Payment> Payments { get; set; }

    public virtual DbSet<Permission> Permissions { get; set; }

    public virtual DbSet<ProgressNote> ProgressNotes { get; set; }

    public virtual DbSet<RefreshToken> RefreshTokens { get; set; }

    public virtual DbSet<RefundRecord> RefundRecords { get; set; }

    public virtual DbSet<Role> Roles { get; set; }

    public virtual DbSet<RolePermission> RolePermissions { get; set; }

    public virtual DbSet<Room> Rooms { get; set; }

    public virtual DbSet<RoomClosure> RoomClosures { get; set; }

    public virtual DbSet<RoomEquipment> RoomEquipments { get; set; }

    public virtual DbSet<Session> Sessions { get; set; }

    public virtual DbSet<SessionResult> SessionResults { get; set; }

    public virtual DbSet<Sport> Sports { get; set; }

    public virtual DbSet<SupportTicket> SupportTickets { get; set; }

    public virtual DbSet<SupportTicketReply> SupportTicketReplies { get; set; }

    public virtual DbSet<SystemSetting> SystemSettings { get; set; }

    public virtual DbSet<TrainingPlan> TrainingPlans { get; set; }

    public virtual DbSet<TrainingPlanVersion> TrainingPlanVersions { get; set; }

    public virtual DbSet<User> Users { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasPostgresExtension("btree_gist");

        modelBuilder.Entity<AiRecommendation>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("ai_recommendations_pkey");

            entity.ToTable("ai_recommendations");

            entity.HasIndex(e => new { e.CoachId, e.CreatedAt }, "idx_ai_recommendations_coach_created");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AppliedAt).HasColumnName("applied_at");
            entity.Property(e => e.AppliedPlanId).HasColumnName("applied_plan_id");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.CoachId).HasColumnName("coach_id");
            entity.Property(e => e.CompletedAt).HasColumnName("completed_at");
            entity.Property(e => e.ContextSnapshot)
                .HasColumnType("jsonb")
                .HasColumnName("context_snapshot");
            entity.Property(e => e.CountsTowardLimit)
                .HasDefaultValue(true)
                .ValueGeneratedNever()
                .HasColumnName("counts_toward_limit");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.ErrorMessage).HasColumnName("error_message");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.RequestNote).HasColumnName("request_note");
            entity.Property(e => e.Result)
                .HasColumnType("jsonb")
                .HasColumnName("result");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'PROCESSING'::character varying")
                .HasColumnName("status");

            entity.HasOne(d => d.AppliedPlan).WithMany(p => p.AiRecommendations)
                .HasForeignKey(d => d.AppliedPlanId)
                .OnDelete(DeleteBehavior.SetNull)
                .HasConstraintName("ai_recommendations_applied_plan_id_fkey");

            entity.HasOne(d => d.Class).WithMany(p => p.AiRecommendations)
                .HasForeignKey(d => d.ClassId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("ai_recommendations_class_id_fkey");

            entity.HasOne(d => d.Coach).WithMany(p => p.AiRecommendationCoaches)
                .HasForeignKey(d => d.CoachId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("ai_recommendations_coach_id_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.AiRecommendationMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("ai_recommendations_member_id_fkey");
        });

        modelBuilder.Entity<Attendance>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("attendances_pkey");

            entity.ToTable("attendances");

            entity.HasIndex(e => e.MemberId, "idx_attendances_member_id");

            entity.HasIndex(e => new { e.SessionId, e.MemberId }, "uq_attendances_session_member").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.RecordedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("recorded_at");
            entity.Property(e => e.RecordedBy).HasColumnName("recorded_by");
            entity.Property(e => e.SessionId).HasColumnName("session_id");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasColumnName("status");

            entity.HasOne(d => d.Member).WithMany(p => p.AttendanceMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("attendances_member_id_fkey");

            entity.HasOne(d => d.RecordedByNavigation).WithMany(p => p.AttendanceRecordedByNavigations)
                .HasForeignKey(d => d.RecordedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("attendances_recorded_by_fkey");

            entity.HasOne(d => d.Session).WithMany(p => p.Attendances)
                .HasForeignKey(d => d.SessionId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("attendances_session_id_fkey");
        });

        modelBuilder.Entity<AuditLog>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("audit_logs_pkey");

            entity.ToTable("audit_logs");

            entity.HasIndex(e => new { e.ActorId, e.CreatedAt }, "idx_audit_logs_actor_created");

            entity.HasIndex(e => e.CreatedAt, "idx_audit_logs_created_at");

            entity.HasIndex(e => new { e.EntityType, e.EntityId }, "idx_audit_logs_entity");

            entity.HasIndex(e => e.EntityCode, "idx_audit_logs_entity_code");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Action)
                .HasMaxLength(50)
                .HasColumnName("action");
            entity.Property(e => e.ActorId).HasColumnName("actor_id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.EntityCode)
                .HasMaxLength(50)
                .HasColumnName("entity_code");
            entity.Property(e => e.EntityId)
                .HasMaxLength(100)
                .HasColumnName("entity_id");
            entity.Property(e => e.EntityType)
                .HasMaxLength(50)
                .HasColumnName("entity_type");
            entity.Property(e => e.IsEmergency).HasColumnName("is_emergency");
            entity.Property(e => e.NewValues)
                .HasColumnType("jsonb")
                .HasColumnName("new_values");
            entity.Property(e => e.OldValues)
                .HasColumnType("jsonb")
                .HasColumnName("old_values");
            entity.Property(e => e.Reason).HasColumnName("reason");

            entity.HasOne(d => d.Actor).WithMany(p => p.AuditLogs)
                .HasForeignKey(d => d.ActorId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("audit_logs_actor_id_fkey");
        });

        modelBuilder.Entity<BodyMeasurement>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("body_measurements_pkey");

            entity.ToTable("body_measurements");

            entity.HasIndex(e => new { e.MemberId, e.MeasuredOn }, "idx_body_measurements_member_date");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ArmCm)
                .HasPrecision(4, 1)
                .HasColumnName("arm_cm");
            entity.Property(e => e.Bmi)
                .HasPrecision(4, 1)
                .HasColumnName("bmi");
            entity.Property(e => e.BmrKcal).HasColumnName("bmr_kcal");
            entity.Property(e => e.BodyFatPct)
                .HasPrecision(3, 1)
                .HasColumnName("body_fat_pct");
            entity.Property(e => e.BpDiastolic).HasColumnName("bp_diastolic");
            entity.Property(e => e.BpSystolic).HasColumnName("bp_systolic");
            entity.Property(e => e.ChestCm)
                .HasPrecision(4, 1)
                .HasColumnName("chest_cm");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.HeightCm)
                .HasPrecision(4, 1)
                .HasColumnName("height_cm");
            entity.Property(e => e.HipCm)
                .HasPrecision(4, 1)
                .HasColumnName("hip_cm");
            entity.Property(e => e.MeasuredOn).HasColumnName("measured_on");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.Method)
                .HasMaxLength(30)
                .HasColumnName("method");
            entity.Property(e => e.Note).HasColumnName("note");
            entity.Property(e => e.RecordedBy).HasColumnName("recorded_by");
            entity.Property(e => e.RestingHr).HasColumnName("resting_hr");
            entity.Property(e => e.SkeletalMuscleKg)
                .HasPrecision(4, 1)
                .HasColumnName("skeletal_muscle_kg");
            entity.Property(e => e.ThighCm)
                .HasPrecision(4, 1)
                .HasColumnName("thigh_cm");
            entity.Property(e => e.UpdatedAt).HasColumnName("updated_at");
            entity.Property(e => e.VisceralFatLevel).HasColumnName("visceral_fat_level");
            entity.Property(e => e.WaistCm)
                .HasPrecision(4, 1)
                .HasColumnName("waist_cm");
            entity.Property(e => e.WaistHipRatio)
                .HasPrecision(3, 2)
                .HasColumnName("waist_hip_ratio");
            entity.Property(e => e.WeightKg)
                .HasPrecision(4, 1)
                .HasColumnName("weight_kg");

            entity.HasOne(d => d.Member).WithMany(p => p.BodyMeasurementMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("body_measurements_member_id_fkey");

            entity.HasOne(d => d.RecordedByNavigation).WithMany(p => p.BodyMeasurementRecordedByNavigations)
                .HasForeignKey(d => d.RecordedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("body_measurements_recorded_by_fkey");
        });

        modelBuilder.Entity<CheckIn>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("check_ins_pkey");

            entity.ToTable("check_ins");

            entity.HasIndex(e => new { e.MemberId, e.CheckedInAt }, "idx_check_ins_member_time");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CheckedInAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("checked_in_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.RecordedBy).HasColumnName("recorded_by");

            entity.HasOne(d => d.Member).WithMany(p => p.CheckInMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("check_ins_member_id_fkey");

            entity.HasOne(d => d.RecordedByNavigation).WithMany(p => p.CheckInRecordedByNavigations)
                .HasForeignKey(d => d.RecordedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("check_ins_recorded_by_fkey");
        });

        modelBuilder.Entity<Class>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("classes_pkey");

            entity.ToTable("classes");

            entity.HasIndex(e => e.CoachId, "idx_classes_coach_id");

            entity.HasIndex(e => e.CourseId, "idx_classes_course_id");

            entity.HasIndex(e => e.Status, "idx_classes_status");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CancelReason).HasColumnName("cancel_reason");
            entity.Property(e => e.CancelledAt).HasColumnName("cancelled_at");
            entity.Property(e => e.Capacity).HasColumnName("capacity");
            entity.Property(e => e.CoachId).HasColumnName("coach_id");
            entity.Property(e => e.CourseId).HasColumnName("course_id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.DaysOfWeek).HasColumnName("days_of_week");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.EndDate).HasColumnName("end_date");
            entity.Property(e => e.EndTime).HasColumnName("end_time");
            entity.Property(e => e.FinishedAt).HasColumnName("finished_at");
            entity.Property(e => e.IsEmergency).HasColumnName("is_emergency");
            entity.Property(e => e.LowEnrollmentAlertedAt).HasColumnName("low_enrollment_alerted_at");
            entity.Property(e => e.LowEnrollmentDismissedAt).HasColumnName("low_enrollment_dismissed_at");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.Price).HasColumnName("price");
            entity.Property(e => e.ReviewInviteSentAt).HasColumnName("review_invite_sent_at");
            entity.Property(e => e.RoomId).HasColumnName("room_id");
            entity.Property(e => e.StartDate).HasColumnName("start_date");
            entity.Property(e => e.StartTime).HasColumnName("start_time");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'DRAFT'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasOne(d => d.Coach).WithMany(p => p.ClassCoaches)
                .HasForeignKey(d => d.CoachId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("classes_coach_id_fkey");

            entity.HasOne(d => d.Course).WithMany(p => p.Classes)
                .HasForeignKey(d => d.CourseId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("classes_course_id_fkey");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.ClassCreatedByNavigations)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("classes_created_by_fkey");

            entity.HasOne(d => d.Room).WithMany(p => p.Classes)
                .HasForeignKey(d => d.RoomId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("classes_room_id_fkey");
        });

        modelBuilder.Entity<ClassReview>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("class_reviews_pkey");

            entity.ToTable("class_reviews");

            entity.HasIndex(e => e.CoachId, "idx_class_reviews_coach_id");

            entity.HasIndex(e => new { e.ClassId, e.MemberId }, "uq_class_reviews_class_member").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.ClassRating).HasColumnName("class_rating");
            entity.Property(e => e.CoachId).HasColumnName("coach_id");
            entity.Property(e => e.CoachRating).HasColumnName("coach_rating");
            entity.Property(e => e.Comment).HasColumnName("comment");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");

            entity.HasOne(d => d.Class).WithMany(p => p.ClassReviews)
                .HasForeignKey(d => d.ClassId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("class_reviews_class_id_fkey");

            entity.HasOne(d => d.Coach).WithMany(p => p.ClassReviewCoaches)
                .HasForeignKey(d => d.CoachId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("class_reviews_coach_id_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.ClassReviewMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("class_reviews_member_id_fkey");
        });

        modelBuilder.Entity<CoachMessage>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("coach_messages_pkey");

            entity.ToTable("coach_messages");

            entity.HasIndex(e => new { e.ClassId, e.SentAt }, "idx_coach_messages_class_sent");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.CoachId).HasColumnName("coach_id");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.DueDate).HasColumnName("due_date");
            entity.Property(e => e.IsClassWide).HasColumnName("is_class_wide");
            entity.Property(e => e.IsHomework).HasColumnName("is_homework");
            entity.Property(e => e.SendEmail).HasColumnName("send_email");
            entity.Property(e => e.SentAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("sent_at");
            entity.Property(e => e.Title).HasColumnName("title");

            entity.HasOne(d => d.Class).WithMany(p => p.CoachMessages)
                .HasForeignKey(d => d.ClassId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("coach_messages_class_id_fkey");

            entity.HasOne(d => d.Coach).WithMany(p => p.CoachMessages)
                .HasForeignKey(d => d.CoachId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("coach_messages_coach_id_fkey");
        });

        modelBuilder.Entity<CoachMessageRecipient>(entity =>
        {
            entity.HasKey(e => new { e.MessageId, e.MemberId }).HasName("coach_message_recipients_pkey");

            entity.ToTable("coach_message_recipients");

            entity.HasIndex(e => new { e.MemberId, e.SeenAt }, "idx_coach_message_recipients_member_seen");

            entity.Property(e => e.MessageId).HasColumnName("message_id");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.SeenAt).HasColumnName("seen_at");

            entity.HasOne(d => d.Member).WithMany(p => p.CoachMessageRecipients)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("coach_message_recipients_member_id_fkey");

            entity.HasOne(d => d.Message).WithMany(p => p.CoachMessageRecipients)
                .HasForeignKey(d => d.MessageId)
                .HasConstraintName("coach_message_recipients_message_id_fkey");
        });

        modelBuilder.Entity<CoachProfile>(entity =>
        {
            entity.HasKey(e => e.UserId).HasName("coach_profiles_pkey");

            entity.ToTable("coach_profiles");

            entity.Property(e => e.UserId)
                .ValueGeneratedNever()
                .HasColumnName("user_id");
            entity.Property(e => e.Bio).HasColumnName("bio");
            entity.Property(e => e.Certifications).HasColumnName("certifications");
            entity.Property(e => e.PhotoUrl).HasColumnName("photo_url");
            entity.Property(e => e.Specialties).HasColumnName("specialties");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
            entity.Property(e => e.YearsExperience).HasColumnName("years_experience");

            entity.HasOne(d => d.User).WithOne(p => p.CoachProfile)
                .HasForeignKey<CoachProfile>(d => d.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("coach_profiles_user_id_fkey");
        });

        modelBuilder.Entity<Course>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("courses_pkey");

            entity.ToTable("courses");

            entity.HasIndex(e => e.SportId, "idx_courses_sport_id");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.LearningOutcome).HasColumnName("learning_outcome");
            entity.Property(e => e.Level)
                .HasMaxLength(30)
                .HasColumnName("level");
            entity.Property(e => e.MinCapacity).HasColumnName("min_capacity");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.SportId).HasColumnName("sport_id");
            entity.Property(e => e.StandardSessions).HasColumnName("standard_sessions");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'ACTIVE'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.Syllabus).HasColumnName("syllabus");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasOne(d => d.Sport).WithMany(p => p.Courses)
                .HasForeignKey(d => d.SportId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("courses_sport_id_fkey");
        });

        modelBuilder.Entity<Enrollment>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("enrollments_pkey");

            entity.ToTable("enrollments");

            entity.HasIndex(e => e.TransferredToId, "enrollments_transferred_to_id_key").IsUnique();

            entity.HasIndex(e => e.MemberId, "idx_enrollments_member_id");

            entity.HasIndex(e => new { e.Status, e.ChoiceDeadline }, "idx_enrollments_status_deadline");

            entity.HasIndex(e => new { e.ClassId, e.MemberId }, "uq_enrollments_active_class_member")
                .IsUnique()
                .HasFilter("((status)::text = ANY ((ARRAY['PENDING_PAYMENT'::character varying, 'ENROLLED'::character varying])::text[]))");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CancelledAt).HasColumnName("cancelled_at");
            entity.Property(e => e.ChoiceDeadline).HasColumnName("choice_deadline");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.EnrolledAt).HasColumnName("enrolled_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'PENDING_PAYMENT'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.TransferredToId).HasColumnName("transferred_to_id");

            entity.HasOne(d => d.Class).WithMany(p => p.Enrollments)
                .HasForeignKey(d => d.ClassId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("enrollments_class_id_fkey");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.EnrollmentCreatedByNavigations)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("enrollments_created_by_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.EnrollmentMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("enrollments_member_id_fkey");

            entity.HasOne(d => d.TransferredTo).WithOne(p => p.InverseTransferredTo)
                .HasForeignKey<Enrollment>(d => d.TransferredToId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("enrollments_transferred_to_id_fkey");
        });

        modelBuilder.Entity<RoomType>(entity =>
        {
            entity.ToTable("room_types");
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.Name).HasColumnName("name").IsConcurrencyToken();
        });

        modelBuilder.Entity<EquipmentUnit>(entity =>
        {
            entity.ToTable("equipment_units");
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.Name).HasColumnName("name").IsConcurrencyToken();
        });

        modelBuilder.Entity<Equipment>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("equipment_pkey");

            entity.ToTable("equipment");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.GroupName)
                .HasMaxLength(30)
                .HasColumnName("group_name");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.Unit).HasColumnName("unit");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
        });

        modelBuilder.Entity<HolidayClosure>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("holiday_closures_pkey");

            entity.ToTable("holiday_closures");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.EndDate).HasColumnName("end_date");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.StartDate).HasColumnName("start_date");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.HolidayClosures)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("holiday_closures_created_by_fkey");
        });

        modelBuilder.Entity<Invoice>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("invoices_pkey");

            entity.ToTable("invoices");

            entity.HasIndex(e => e.OrderId, "idx_invoices_order_id");

            entity.HasIndex(e => e.OriginalId, "idx_invoices_original_id");

            entity.HasIndex(e => e.ReceiptNo, "invoices_receipt_no_key").IsUnique();

            entity.HasIndex(e => e.OriginalId, "uq_invoices_one_void_per_original")
                .IsUnique()
                .HasFilter("((kind)::text = 'VOID'::text)");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Amount).HasColumnName("amount");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.IssuedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("issued_at");
            entity.Property(e => e.IssuedBy).HasColumnName("issued_by");
            entity.Property(e => e.Kind)
                .HasMaxLength(30)
                .HasDefaultValueSql("'ORIGINAL'::character varying")
                .HasColumnName("kind");
            entity.Property(e => e.OrderId).HasColumnName("order_id");
            entity.Property(e => e.OriginalId).HasColumnName("original_id");
            entity.Property(e => e.PayerName).HasColumnName("payer_name");
            entity.Property(e => e.PaymentId).HasColumnName("payment_id");
            entity.Property(e => e.Reason).HasColumnName("reason");
            entity.Property(e => e.ReceiptNo)
                .HasMaxLength(20)
                .HasColumnName("receipt_no");

            entity.HasOne(d => d.IssuedByNavigation).WithMany(p => p.Invoices)
                .HasForeignKey(d => d.IssuedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("invoices_issued_by_fkey");

            entity.HasOne(d => d.Order).WithMany(p => p.Invoices)
                .HasForeignKey(d => d.OrderId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("invoices_order_id_fkey");

            entity.HasOne(d => d.Original).WithMany(p => p.InverseOriginal)
                .HasForeignKey(d => d.OriginalId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("invoices_original_id_fkey");

            entity.HasOne(d => d.Payment).WithMany(p => p.Invoices)
                .HasForeignKey(d => d.PaymentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("invoices_payment_id_fkey");
        });

        modelBuilder.Entity<MemberProfile>(entity =>
        {
            entity.HasKey(e => e.UserId).HasName("member_profiles_pkey");

            entity.ToTable("member_profiles");

            entity.HasIndex(e => e.MemberCode, "member_profiles_member_code_key").IsUnique();

            entity.Property(e => e.UserId)
                .ValueGeneratedNever()
                .HasColumnName("user_id");
            entity.Property(e => e.AiConsent).HasColumnName("ai_consent");
            entity.Property(e => e.AiConsentAt).HasColumnName("ai_consent_at");
            entity.Property(e => e.AvatarUrl).HasColumnName("avatar_url");
            entity.Property(e => e.DateOfBirth).HasColumnName("date_of_birth");
            entity.Property(e => e.EmergencyContactName).HasColumnName("emergency_contact_name");
            entity.Property(e => e.EmergencyContactPhone)
                .HasMaxLength(10)
                .HasColumnName("emergency_contact_phone");
            entity.Property(e => e.Gender)
                .HasMaxLength(30)
                .HasColumnName("gender");
            entity.Property(e => e.HasHealthFlag).HasColumnName("has_health_flag");
            entity.Property(e => e.HealthAnswers)
                .HasColumnType("jsonb")
                .HasColumnName("health_answers");
            entity.Property(e => e.HealthDeclaredAt).HasColumnName("health_declared_at");
            entity.Property(e => e.HealthNote).HasColumnName("health_note");
            entity.Property(e => e.InjuryNote).HasColumnName("injury_note");
            entity.Property(e => e.MemberCode)
                .HasMaxLength(7)
                .HasColumnName("member_code");
            entity.Property(e => e.TrainingGoal).HasColumnName("training_goal");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasOne(d => d.User).WithOne(p => p.MemberProfile)
                .HasForeignKey<MemberProfile>(d => d.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("member_profiles_user_id_fkey");
        });

        modelBuilder.Entity<Membership>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("memberships_pkey");

            entity.ToTable("memberships");

            entity.HasIndex(e => new { e.MemberId, e.EndDate }, "idx_memberships_member_end");

            entity.HasIndex(e => new { e.Status, e.EndDate }, "idx_memberships_status_end");

            entity.HasIndex(e => e.MemberId, "uq_memberships_one_active_per_member")
                .IsUnique()
                .HasFilter("((status)::text = 'ACTIVE'::text)");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.DurationDays).HasColumnName("duration_days");
            entity.Property(e => e.EndDate).HasColumnName("end_date");
            entity.Property(e => e.ExpiryRemindedAt).HasColumnName("expiry_reminded_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.PlanId).HasColumnName("plan_id");
            entity.Property(e => e.Price).HasColumnName("price");
            entity.Property(e => e.StartDate).HasColumnName("start_date");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'PENDING_PAYMENT'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.MembershipCreatedByNavigations)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("memberships_created_by_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.MembershipMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("memberships_member_id_fkey");

            entity.HasOne(d => d.Plan).WithMany(p => p.Memberships)
                .HasForeignKey(d => d.PlanId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("memberships_plan_id_fkey");
        });

        modelBuilder.Entity<MembershipAdjustment>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("membership_adjustments_pkey");

            entity.ToTable("membership_adjustments");

            entity.HasIndex(e => e.MembershipId, "idx_membership_adjustments_membership_id");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AdjustedBy).HasColumnName("adjusted_by");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Days).HasColumnName("days");
            entity.Property(e => e.MembershipId).HasColumnName("membership_id");
            entity.Property(e => e.Reason).HasColumnName("reason");

            entity.HasOne(d => d.AdjustedByNavigation).WithMany(p => p.MembershipAdjustments)
                .HasForeignKey(d => d.AdjustedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("membership_adjustments_adjusted_by_fkey");

            entity.HasOne(d => d.Membership).WithMany(p => p.MembershipAdjustments)
                .HasForeignKey(d => d.MembershipId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("membership_adjustments_membership_id_fkey");
        });

        modelBuilder.Entity<MembershipPlan>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("membership_plans_pkey");

            entity.ToTable("membership_plans");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.DurationDays).HasColumnName("duration_days");
            entity.Property(e => e.IsOnSale)
                .HasDefaultValue(true)
                .ValueGeneratedNever()
                .HasColumnName("is_on_sale");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.Price).HasColumnName("price");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
        });

        modelBuilder.Entity<Notification>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("notifications_pkey");

            entity.ToTable("notifications");

            entity.HasIndex(e => new { e.UserId, e.ReadAt }, "idx_notifications_user_read");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.EventType)
                .HasMaxLength(50)
                .HasColumnName("event_type");
            entity.Property(e => e.Link).HasColumnName("link");
            entity.Property(e => e.ReadAt).HasColumnName("read_at");
            entity.Property(e => e.Title).HasColumnName("title");
            entity.Property(e => e.UserId).HasColumnName("user_id");

            entity.HasOne(d => d.User).WithMany(p => p.Notifications)
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("notifications_user_id_fkey");
        });

        modelBuilder.Entity<Order>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("orders_pkey");

            entity.ToTable("orders");

            entity.HasIndex(e => e.EnrollmentId, "idx_orders_enrollment_id");

            entity.HasIndex(e => e.MemberId, "idx_orders_member_id");

            entity.HasIndex(e => e.MembershipId, "idx_orders_membership_id");

            entity.HasIndex(e => e.SourceEnrollmentId, "idx_orders_source_enrollment_id").HasFilter("(source_enrollment_id IS NOT NULL)");

            entity.HasIndex(e => e.SourceOrderId, "idx_orders_source_order_id").HasFilter("(source_order_id IS NOT NULL)");

            entity.HasIndex(e => new { e.Status, e.ExpiresAt }, "idx_orders_status_expires");

            entity.HasIndex(e => e.OrderCode, "orders_order_code_key").IsUnique();

            entity.HasIndex(e => e.MemberId, "uq_orders_one_pending_membership_per_member")
                .IsUnique()
                .HasFilter("(((order_type)::text = 'MEMBERSHIP'::text) AND ((status)::text = 'PENDING'::text))");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Amount).HasColumnName("amount");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(e => e.ExpiresAt).HasColumnName("expires_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.MembershipId).HasColumnName("membership_id");
            entity.Property(e => e.OrderCode)
                .HasMaxLength(10)
                .HasColumnName("order_code");
            entity.Property(e => e.OrderType)
                .HasMaxLength(30)
                .HasColumnName("order_type");
            entity.Property(e => e.PaidAt).HasColumnName("paid_at");
            entity.Property(e => e.QrCreatedAt).HasColumnName("qr_created_at");
            entity.Property(e => e.QrIssuedBy).HasColumnName("qr_issued_by");
            entity.Property(e => e.QrCancelPending).HasColumnName("qr_cancel_pending");
            entity.HasIndex(e => e.Id, "idx_orders_pending_qr_cancel").HasFilter("qr_cancel_pending");
            entity.Property(e => e.QrBlockedAt).HasColumnName("qr_blocked_at");
            entity.HasIndex(e => e.ProviderRef, "uq_orders_provider_ref").IsUnique().HasFilter("provider_ref IS NOT NULL");
            entity.HasIndex(e => new { e.QrIssuedBy, e.QrCreatedAt }, "idx_orders_qr_issuer_time").HasFilter("qr_created_at IS NOT NULL");
            entity.HasIndex(e => new { e.MemberId, e.QrBlockedAt }, "idx_orders_member_block").HasFilter("qr_blocked_at IS NOT NULL");
            entity.HasOne<User>().WithMany().HasForeignKey(e => e.QrIssuedBy);
            entity.Property(e => e.ProviderRef)
                .HasMaxLength(100)
                .HasColumnName("provider_ref");
            entity.Property(e => e.QrContent).HasColumnName("qr_content");
            entity.Property(e => e.ReconciledAt).HasColumnName("reconciled_at");
            entity.Property(e => e.Resolution)
                .HasMaxLength(30)
                .HasColumnName("resolution");
            entity.Property(e => e.ResolutionNote).HasColumnName("resolution_note");
            entity.Property(e => e.ResolvedAt).HasColumnName("resolved_at");
            entity.Property(e => e.ResolvedBy).HasColumnName("resolved_by");
            entity.Property(e => e.ReviewReason)
                .HasMaxLength(30)
                .HasColumnName("review_reason");
            entity.Property(e => e.SourceEnrollmentId).HasColumnName("source_enrollment_id");
            entity.Property(e => e.SourceOrderId).HasColumnName("source_order_id");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'PENDING'::character varying")
                .HasColumnName("status");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.OrderCreatedByNavigations)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_created_by_fkey");

            entity.HasOne(d => d.Enrollment).WithMany(p => p.OrderEnrollments)
                .HasForeignKey(d => d.EnrollmentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_enrollment_id_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.OrderMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_member_id_fkey");

            entity.HasOne(d => d.Membership).WithMany(p => p.Orders)
                .HasForeignKey(d => d.MembershipId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_membership_id_fkey");

            entity.HasOne(d => d.ResolvedByNavigation).WithMany(p => p.OrderResolvedByNavigations)
                .HasForeignKey(d => d.ResolvedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_resolved_by_fkey");

            entity.HasOne(d => d.SourceEnrollment).WithMany(p => p.OrderSourceEnrollments)
                .HasForeignKey(d => d.SourceEnrollmentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_source_enrollment_id_fkey");

            entity.HasOne(d => d.SourceOrder).WithMany(p => p.InverseSourceOrder)
                .HasForeignKey(d => d.SourceOrderId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("orders_source_order_id_fkey");
        });

        modelBuilder.Entity<OtpCode>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("otp_codes_pkey");

            entity.ToTable("otp_codes");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AttemptCount).HasColumnName("attempt_count");
            entity.Property(e => e.CodeHash).HasColumnName("code_hash");
            entity.Property(e => e.ConsumedAt).HasColumnName("consumed_at");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Email).HasColumnName("email");
            entity.Property(e => e.ExpiresAt).HasColumnName("expires_at");
            entity.Property(e => e.Purpose)
                .HasMaxLength(30)
                .HasColumnName("purpose");
            entity.Property(e => e.UserId).HasColumnName("user_id");
            entity.Property(e => e.VerifiedAt).HasColumnName("verified_at");

            entity.HasOne(d => d.User).WithMany(p => p.OtpCodes)
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("otp_codes_user_id_fkey");
        });

        modelBuilder.Entity<Payment>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("payments_pkey");

            entity.ToTable("payments");

            entity.HasIndex(e => new { e.CollectedBy, e.ReceivedAt }, "idx_payments_collected_received");

            entity.HasIndex(e => e.OrderId, "idx_payments_order_id");

            entity.HasIndex(e => e.ProviderTxnId, "payments_provider_txn_id_key").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Amount).HasColumnName("amount");
            entity.Property(e => e.CashReceived).HasColumnName("cash_received");
            entity.Property(e => e.CollectedBy).HasColumnName("collected_by");
            entity.Property(e => e.DuplicateResolvedAt).HasColumnName("duplicate_resolved_at");
            entity.Property(e => e.DuplicateResolvedBy).HasColumnName("duplicate_resolved_by");
            entity.Property(e => e.IsDuplicate).HasColumnName("is_duplicate");
            entity.Property(e => e.Method)
                .HasMaxLength(30)
                .HasColumnName("method");
            entity.Property(e => e.Note).HasColumnName("note");
            entity.Property(e => e.OrderId).HasColumnName("order_id");
            entity.Property(e => e.ProviderTxnId)
                .HasMaxLength(100)
                .HasColumnName("provider_txn_id");
            entity.Property(e => e.RawPayload)
                .HasColumnType("jsonb")
                .HasColumnName("raw_payload");
            entity.Property(e => e.ReceivedAt).HasColumnName("received_at");

            entity.HasOne(d => d.CollectedByNavigation).WithMany(p => p.PaymentCollectedByNavigations)
                .HasForeignKey(d => d.CollectedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("payments_collected_by_fkey");

            entity.HasOne(d => d.DuplicateResolvedByNavigation).WithMany(p => p.PaymentDuplicateResolvedByNavigations)
                .HasForeignKey(d => d.DuplicateResolvedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("payments_duplicate_resolved_by_fkey");

            entity.HasOne(d => d.Order).WithMany(p => p.Payments)
                .HasForeignKey(d => d.OrderId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("payments_order_id_fkey");
        });

        modelBuilder.Entity<Permission>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("permissions_pkey");

            entity.ToTable("permissions");

            entity.HasIndex(e => e.Code, "permissions_code_key").IsUnique();

            entity.Property(e => e.Id)
                .ValueGeneratedNever()
                .HasColumnName("id");
            entity.Property(e => e.Code)
                .HasMaxLength(50)
                .HasColumnName("code");
            entity.Property(e => e.GroupName)
                .HasMaxLength(50)
                .HasColumnName("group_name");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.ParentId).HasColumnName("parent_id");

            entity.HasOne(d => d.Parent).WithMany(p => p.InverseParent)
                .HasForeignKey(d => d.ParentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("permissions_parent_id_fkey");
        });

        modelBuilder.Entity<ProgressNote>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("progress_notes_pkey");

            entity.ToTable("progress_notes");

            entity.HasIndex(e => new { e.MemberId, e.ClassId }, "idx_progress_notes_member_class");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.CoachId).HasColumnName("coach_id");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.UpdatedAt).HasColumnName("updated_at");

            entity.HasOne(d => d.Class).WithMany(p => p.ProgressNotes)
                .HasForeignKey(d => d.ClassId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("progress_notes_class_id_fkey");

            entity.HasOne(d => d.Coach).WithMany(p => p.ProgressNoteCoaches)
                .HasForeignKey(d => d.CoachId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("progress_notes_coach_id_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.ProgressNoteMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("progress_notes_member_id_fkey");
        });

        modelBuilder.Entity<RefreshToken>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("refresh_tokens_pkey");

            entity.ToTable("refresh_tokens");

            entity.HasIndex(e => e.ExpiresAt, "idx_refresh_tokens_expires_at");

            entity.HasIndex(e => e.UserId, "idx_refresh_tokens_user_id");

            entity.HasIndex(e => e.TokenHash, "refresh_tokens_token_hash_key").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeviceInfo).HasColumnName("device_info");
            entity.Property(e => e.ExpiresAt).HasColumnName("expires_at");
            entity.Property(e => e.RevokedAt).HasColumnName("revoked_at");
            entity.Property(e => e.TokenHash).HasColumnName("token_hash");
            entity.Property(e => e.UserId).HasColumnName("user_id");

            entity.HasOne(d => d.User).WithMany(p => p.RefreshTokens)
                .HasForeignKey(d => d.UserId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("refresh_tokens_user_id_fkey");
        });

        modelBuilder.Entity<RefundRecord>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("refund_records_pkey");

            entity.ToTable("refund_records");

            entity.HasIndex(e => e.EnrollmentId, "idx_refund_records_enrollment_id");

            entity.HasIndex(e => e.OrderId, "idx_refund_records_order_id");

            entity.HasIndex(e => e.PaymentId, "idx_refund_records_payment_id");

            entity.HasIndex(e => e.TransferDate, "idx_refund_records_transfer_date");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Amount).HasColumnName("amount");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.EnrollmentId).HasColumnName("enrollment_id");
            entity.Property(e => e.Note).HasColumnName("note");
            entity.Property(e => e.OrderId).HasColumnName("order_id");
            entity.Property(e => e.PaymentId).HasColumnName("payment_id");
            entity.Property(e => e.RecordedBy).HasColumnName("recorded_by");
            entity.Property(e => e.ReferenceCode)
                .HasMaxLength(50)
                .HasColumnName("reference_code");
            entity.Property(e => e.TransferDate).HasColumnName("transfer_date");

            entity.HasOne(d => d.Enrollment).WithMany(p => p.RefundRecords)
                .HasForeignKey(d => d.EnrollmentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("refund_records_enrollment_id_fkey");

            entity.HasOne(d => d.Order).WithMany(p => p.RefundRecords)
                .HasForeignKey(d => d.OrderId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("refund_records_order_id_fkey");

            entity.HasOne(d => d.Payment).WithMany(p => p.RefundRecords)
                .HasForeignKey(d => d.PaymentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("refund_records_payment_id_fkey");

            entity.HasOne(d => d.RecordedByNavigation).WithMany(p => p.RefundRecords)
                .HasForeignKey(d => d.RecordedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("refund_records_recorded_by_fkey");
        });

        modelBuilder.Entity<Role>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("roles_pkey");

            entity.ToTable("roles");

            entity.HasIndex(e => e.Code, "roles_code_key").IsUnique();

            entity.Property(e => e.Id)
                .ValueGeneratedNever()
                .HasColumnName("id");
            entity.Property(e => e.Code)
                .HasMaxLength(20)
                .HasColumnName("code");
            entity.Property(e => e.Name).HasColumnName("name");
        });

        modelBuilder.Entity<RolePermission>(entity =>
        {
            entity.HasKey(e => new { e.RoleId, e.PermissionId }).HasName("role_permissions_pkey");

            entity.ToTable("role_permissions");

            entity.Property(e => e.RoleId).HasColumnName("role_id");
            entity.Property(e => e.PermissionId).HasColumnName("permission_id");
            entity.Property(e => e.IsCore).HasColumnName("is_core");
            entity.Property(e => e.IsDefault).HasColumnName("is_default");
            entity.Property(e => e.IsEnabled).HasColumnName("is_enabled");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
            entity.Property(e => e.UpdatedBy).HasColumnName("updated_by");

            entity.HasOne(d => d.Permission).WithMany(p => p.RolePermissions)
                .HasForeignKey(d => d.PermissionId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("role_permissions_permission_id_fkey");

            entity.HasOne(d => d.Role).WithMany(p => p.RolePermissions)
                .HasForeignKey(d => d.RoleId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("role_permissions_role_id_fkey");

            entity.HasOne(d => d.UpdatedByNavigation).WithMany(p => p.RolePermissions)
                .HasForeignKey(d => d.UpdatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("role_permissions_updated_by_fkey");
        });

        modelBuilder.Entity<Room>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("rooms_pkey");

            entity.ToTable("rooms");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AreaM2)
                .HasPrecision(8, 2)
                .HasColumnName("area_m2");
            entity.Property(e => e.Capacity).HasColumnName("capacity");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.ImageUrls).HasColumnName("image_urls");
            entity.Property(e => e.Location).HasColumnName("location");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.RoomType).HasColumnName("room_type");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'ACTIVE'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasMany(d => d.Sports).WithMany(p => p.Rooms)
                .UsingEntity<Dictionary<string, object>>(
                    "RoomSport",
                    r => r.HasOne<Sport>().WithMany()
                        .HasForeignKey("SportId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .HasConstraintName("room_sports_sport_id_fkey"),
                    l => l.HasOne<Room>().WithMany()
                        .HasForeignKey("RoomId")
                        .HasConstraintName("room_sports_room_id_fkey"),
                    j =>
                    {
                        j.HasKey("RoomId", "SportId").HasName("room_sports_pkey");
                        j.ToTable("room_sports");
                        j.IndexerProperty<int>("RoomId").HasColumnName("room_id");
                        j.IndexerProperty<int>("SportId").HasColumnName("sport_id");
                    });
        });

        modelBuilder.Entity<RoomClosure>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("room_closures_pkey");

            entity.ToTable("room_closures");

            entity.HasIndex(e => new { e.RoomId, e.StartsAt }, "idx_room_closures_room_starts");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ClosureType)
                .HasMaxLength(30)
                .HasColumnName("closure_type");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.EndsAt).HasColumnName("ends_at");
            entity.Property(e => e.Note).HasColumnName("note");
            entity.Property(e => e.RoomId).HasColumnName("room_id");
            entity.Property(e => e.StartsAt).HasColumnName("starts_at");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'ACTIVE'::character varying")
                .HasColumnName("status");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.RoomClosures)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("room_closures_created_by_fkey");

            entity.HasOne(d => d.Room).WithMany(p => p.RoomClosures)
                .HasForeignKey(d => d.RoomId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("room_closures_room_id_fkey");
        });

        modelBuilder.Entity<RoomEquipment>(entity =>
        {
            entity.HasKey(e => new { e.RoomId, e.EquipmentId }).HasName("room_equipment_pkey");

            entity.ToTable("room_equipment");

            entity.Property(e => e.RoomId).HasColumnName("room_id");
            entity.Property(e => e.EquipmentId).HasColumnName("equipment_id");
            entity.Property(e => e.BrokenQty).HasColumnName("broken_qty");
            entity.Property(e => e.TotalQty).HasColumnName("total_qty");

            entity.HasOne(d => d.Equipment).WithMany(p => p.RoomEquipments)
                .HasForeignKey(d => d.EquipmentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("room_equipment_equipment_id_fkey");

            entity.HasOne(d => d.Room).WithMany(p => p.RoomEquipments)
                .HasForeignKey(d => d.RoomId)
                .HasConstraintName("room_equipment_room_id_fkey");
        });

        modelBuilder.Entity<Session>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("sessions_pkey");

            entity.ToTable("sessions");

            entity.HasIndex(e => new { e.CoachId, e.StartsAt }, "idx_sessions_coach_starts_at");

            entity.HasIndex(e => new { e.RoomId, e.StartsAt }, "idx_sessions_room_starts_at");

            entity.HasIndex(e => e.StartsAt, "idx_sessions_starts_at");

            entity.HasIndex(e => new { e.ClassId, e.SeqNo }, "uq_sessions_class_seq").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AttendanceLockedAt).HasColumnName("attendance_locked_at");
            entity.Property(e => e.CancelReason).HasColumnName("cancel_reason");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.CoachId).HasColumnName("coach_id");
            entity.Property(e => e.EndsAt).HasColumnName("ends_at");
            entity.Property(e => e.IsEmergency).HasColumnName("is_emergency");
            entity.Property(e => e.IsSubstitute).HasColumnName("is_substitute");
            entity.Property(e => e.ReminderSentAt).HasColumnName("reminder_sent_at");
            entity.Property(e => e.RoomId).HasColumnName("room_id");
            entity.Property(e => e.SessionType).HasColumnName("session_type").HasMaxLength(30);
            entity.Property(e => e.MakeupForSessionId).HasColumnName("makeup_for_session_id");
            entity.Property(e => e.SeqNo).HasColumnName("seq_no");
            entity.Property(e => e.StartsAt).HasColumnName("starts_at");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'DRAFT'::character varying")
                .HasColumnName("status");

            entity.HasOne(d => d.Class).WithMany(p => p.Sessions)
                .HasForeignKey(d => d.ClassId)
                .HasConstraintName("sessions_class_id_fkey");

            entity.HasOne(d => d.Coach).WithMany(p => p.Sessions)
                .HasForeignKey(d => d.CoachId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("sessions_coach_id_fkey");

            entity.HasOne(d => d.Room).WithMany(p => p.Sessions)
                .HasForeignKey(d => d.RoomId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("sessions_room_id_fkey");
        });

        modelBuilder.Entity<SessionResult>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("session_results_pkey");

            entity.ToTable("session_results");

            entity.HasIndex(e => e.MemberId, "idx_session_results_member_id");

            entity.HasIndex(e => new { e.SessionId, e.MemberId }, "uq_session_results_session_member").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CompletionLevel).HasColumnName("completion_level");
            entity.Property(e => e.MemberId).HasColumnName("member_id");
            entity.Property(e => e.Metrics)
                .HasColumnType("jsonb")
                .HasColumnName("metrics");
            entity.Property(e => e.Note).HasColumnName("note");
            entity.Property(e => e.RecordedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("recorded_at");
            entity.Property(e => e.RecordedBy).HasColumnName("recorded_by");
            entity.Property(e => e.SessionId).HasColumnName("session_id");

            entity.HasOne(d => d.Member).WithMany(p => p.SessionResultMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("session_results_member_id_fkey");

            entity.HasOne(d => d.RecordedByNavigation).WithMany(p => p.SessionResultRecordedByNavigations)
                .HasForeignKey(d => d.RecordedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("session_results_recorded_by_fkey");

            entity.HasOne(d => d.Session).WithMany(p => p.SessionResults)
                .HasForeignKey(d => d.SessionId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("session_results_session_id_fkey");
        });

        modelBuilder.Entity<Sport>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("sports_pkey");

            entity.ToTable("sports");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.ImageUrl).HasColumnName("image_url");
            entity.Property(e => e.Name).HasColumnName("name");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'ACTIVE'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
        });

        modelBuilder.Entity<SupportTicket>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("support_tickets_pkey");

            entity.ToTable("support_tickets");

            entity.HasIndex(e => e.OwnerId, "idx_support_tickets_owner_id");

            entity.HasIndex(e => new { e.Status, e.CreatedAt }, "idx_support_tickets_status_created");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Category)
                .HasMaxLength(30)
                .HasColumnName("category");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.EquipmentId).HasColumnName("equipment_id");
            entity.Property(e => e.OwnerId).HasColumnName("owner_id");
            entity.Property(e => e.RoomId).HasColumnName("room_id");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'NEW'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.Title).HasColumnName("title");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.SupportTicketCreatedByNavigations)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("support_tickets_created_by_fkey");

            entity.HasOne(d => d.Equipment).WithMany(p => p.SupportTickets)
                .HasForeignKey(d => d.EquipmentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("support_tickets_equipment_id_fkey");

            entity.HasOne(d => d.Owner).WithMany(p => p.SupportTicketOwners)
                .HasForeignKey(d => d.OwnerId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("support_tickets_owner_id_fkey");

            entity.HasOne(d => d.Room).WithMany(p => p.SupportTickets)
                .HasForeignKey(d => d.RoomId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("support_tickets_room_id_fkey");
        });

        modelBuilder.Entity<SupportTicketImage>(image =>
        {
            image.ToTable("support_ticket_images");
            image.HasOne<SupportTicket>().WithMany(t => t.Images).HasForeignKey(i => i.TicketId);
            image.Property(i => i.TicketId).HasColumnName("ticket_id");
            image.Property(i => i.Position).HasColumnName("position");
            image.Property(i => i.ContentType).HasColumnName("content_type");
            image.Property(i => i.Content).HasColumnName("content");
            image.HasKey(i => new { i.TicketId, i.Position });
        });

        modelBuilder.Entity<SupportTicketReply>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("support_ticket_replies_pkey");

            entity.ToTable("support_ticket_replies");

            entity.HasIndex(e => new { e.TicketId, e.CreatedAt }, "idx_support_ticket_replies_ticket_created");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.AuthorId).HasColumnName("author_id");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.StatusAfter)
                .HasMaxLength(30)
                .HasColumnName("status_after");
            entity.Property(e => e.TicketId).HasColumnName("ticket_id");

            entity.HasOne(d => d.Author).WithMany(p => p.SupportTicketReplies)
                .HasForeignKey(d => d.AuthorId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("support_ticket_replies_author_id_fkey");

            entity.HasOne(d => d.Ticket).WithMany(p => p.SupportTicketReplies)
                .HasForeignKey(d => d.TicketId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("support_ticket_replies_ticket_id_fkey");
        });

        modelBuilder.Entity<SystemSetting>(entity =>
        {
            entity.HasKey(e => e.Key).HasName("system_settings_pkey");

            entity.ToTable("system_settings");

            entity.Property(e => e.Key)
                .HasMaxLength(100)
                .HasColumnName("key");
            entity.Property(e => e.DefaultValue).HasColumnName("default_value");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.GroupName)
                .HasMaxLength(50)
                .HasColumnName("group_name");
            entity.Property(e => e.Unit)
                .HasMaxLength(30)
                .HasColumnName("unit");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
            entity.Property(e => e.UpdatedBy).HasColumnName("updated_by");
            entity.Property(e => e.Value).HasColumnName("value");
            entity.Property(e => e.ValueType)
                .HasMaxLength(20)
                .HasColumnName("value_type");

            entity.HasOne(d => d.UpdatedByNavigation).WithMany(p => p.SystemSettings)
                .HasForeignKey(d => d.UpdatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("system_settings_updated_by_fkey");
        });

        modelBuilder.Entity<TrainingPlan>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("training_plans_pkey");

            entity.ToTable("training_plans");

            entity.HasIndex(e => new { e.ClassId, e.MemberId }, "idx_training_plans_class_member")
                .HasFilter("(deleted_at IS NULL)");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.ClassId).HasColumnName("class_id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.DeletedAt).HasColumnName("deleted_at");
            entity.Property(e => e.MemberId).HasColumnName("member_id");

            entity.HasOne(d => d.Class).WithMany(p => p.TrainingPlans)
                .HasForeignKey(d => d.ClassId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("training_plans_class_id_fkey");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.TrainingPlanCreatedByNavigations)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("training_plans_created_by_fkey");

            entity.HasOne(d => d.Member).WithMany(p => p.TrainingPlanMembers)
                .HasForeignKey(d => d.MemberId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("training_plans_member_id_fkey");
        });

        modelBuilder.Entity<TrainingPlanVersion>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("training_plan_versions_pkey");

            entity.ToTable("training_plan_versions");

            entity.HasIndex(e => new { e.PlanId, e.VersionNo }, "uq_training_plan_versions_plan_ver").IsUnique();

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.Content).HasColumnName("content");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.EffectiveFrom).HasColumnName("effective_from");
            entity.Property(e => e.EffectiveTo).HasColumnName("effective_to");
            entity.Property(e => e.PlanId).HasColumnName("plan_id");
            entity.Property(e => e.Title).HasColumnName("title");
            entity.Property(e => e.VersionNo).HasColumnName("version_no");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.TrainingPlanVersions)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("training_plan_versions_created_by_fkey");

            entity.HasOne(d => d.Plan).WithMany(p => p.TrainingPlanVersions)
                .HasForeignKey(d => d.PlanId)
                .HasConstraintName("training_plan_versions_plan_id_fkey");
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasMany(d => d.TeachingSports).WithMany()
                .UsingEntity<Dictionary<string, object>>(
                    "CoachSport",
                    r => r.HasOne<Sport>().WithMany()
                        .HasForeignKey("SportId")
                        .OnDelete(DeleteBehavior.Restrict)
                        .HasConstraintName("coach_sports_sport_id_fkey"),
                    l => l.HasOne<User>().WithMany()
                        .HasForeignKey("CoachId")
                        .HasConstraintName("coach_sports_coach_id_fkey"),
                    j =>
                    {
                        j.HasKey("CoachId", "SportId").HasName("coach_sports_pkey");
                        j.ToTable("coach_sports");
                        j.IndexerProperty<int>("CoachId").HasColumnName("coach_id");
                        j.IndexerProperty<int>("SportId").HasColumnName("sport_id");
                    });

            entity.HasKey(e => e.Id).HasName("users_pkey");

            entity.ToTable("users");

            entity.HasIndex(e => e.Phone, "idx_users_phone").HasFilter("(phone IS NOT NULL)");

            entity.HasIndex(e => e.RoleId, "idx_users_role_id");

            entity.HasIndex(e => e.Status, "idx_users_status");

            entity.Property(e => e.Id).HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.CreatedBy).HasColumnName("created_by");
            entity.Property(e => e.Email).HasColumnName("email");
            entity.Property(e => e.FailedLoginCount).HasColumnName("failed_login_count");
            entity.Property(e => e.FullName).HasColumnName("full_name");
            entity.Property(e => e.LastLoginAt).HasColumnName("last_login_at");
            entity.Property(e => e.LockReason).HasColumnName("lock_reason");
            entity.Property(e => e.LoginLockedUntil).HasColumnName("login_locked_until");
            entity.Property(e => e.MustChangePassword).HasColumnName("must_change_password");
            entity.Property(e => e.PasswordHash).HasColumnName("password_hash");
            entity.Property(e => e.Phone)
                .HasMaxLength(10)
                .HasColumnName("phone");
            entity.Property(e => e.RoleId).HasColumnName("role_id");
            entity.Property(e => e.Status)
                .HasMaxLength(30)
                .HasDefaultValueSql("'ACTIVE'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");

            entity.HasOne(d => d.CreatedByNavigation).WithMany(p => p.InverseCreatedByNavigation)
                .HasForeignKey(d => d.CreatedBy)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("users_created_by_fkey");

            entity.HasOne(d => d.Role).WithMany(p => p.Users)
                .HasForeignKey(d => d.RoleId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("users_role_id_fkey");
        });

        ConfigureCustomRules(modelBuilder);
    }

    /// <summary>
    /// Hand-written EF Core rules (xmin concurrency + leaf soft-delete filters).
    /// Keep these rules if re-running "dotnet ef dbcontext scaffold --force" (see backend/AGENTS.md).
    /// </summary>
    private static void ConfigureCustomRules(ModelBuilder modelBuilder)
    {
        // Optimistic concurrency via PostgreSQL system column "xmin"
        modelBuilder.Entity<Class>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Order>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Payment>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<SystemSetting>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Enrollment>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Membership>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<SupportTicket>().Property<uint>("xmin").IsRowVersion();
        modelBuilder.Entity<Room>().Property<uint>("xmin").IsRowVersion();

        // Global soft-delete filters only for leaf entities (no required child FKs).
        // Parent catalog tables (Sport, Course, MembershipPlan, Class) intentionally filter
        // "DeletedAt == null" explicitly in catalog queries so historical JOINs (Memberships,
        // Enrollments, Sessions) are never silently dropped when a parent is soft-deleted.
        modelBuilder.Entity<HolidayClosure>().HasQueryFilter(e => e.DeletedAt == null);
        modelBuilder.Entity<ProgressNote>().HasQueryFilter(e => e.DeletedAt == null);
        modelBuilder.Entity<BodyMeasurement>().HasQueryFilter(e => e.DeletedAt == null);
    }

    /// <summary>
    /// Automatically refreshes UpdatedAt (UTC) on modified entities before saving.
    /// </summary>
    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        DateTime utcNow = DateTime.UtcNow;

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State != EntityState.Modified)
            {
                continue;
            }

            var updatedAtProperty = entry.Properties.FirstOrDefault(p => p.Metadata.Name == "UpdatedAt");
            if (updatedAtProperty != null)
            {
                updatedAtProperty.CurrentValue = utcNow;
            }
        }

        return base.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// Runs multi-step writes atomically inside a PostgreSQL transaction.
    /// Participates in an ambient transaction if one is already open.
    /// </summary>
    public async Task ExecuteInTransactionAsync(
        Func<CancellationToken, Task> action,
        CancellationToken cancellationToken = default)
    {
        if (!Database.IsRelational() || Database.CurrentTransaction != null)
        {
            await action(cancellationToken);
            return;
        }

        await using var transaction = await Database.BeginTransactionAsync(cancellationToken);
        await action(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    /// <summary>
    /// Acquires a PostgreSQL transaction-scoped advisory lock keyed by lockKey.
    /// </summary>
    public async Task AcquireAdvisoryLockAsync(
        string lockKey,
        CancellationToken cancellationToken = default)
    {
        if (!Database.IsRelational())
        {
            return;
        }

        await Database.ExecuteSqlInterpolatedAsync(
            $"SELECT pg_advisory_xact_lock(hashtextextended({lockKey}, 0))",
            cancellationToken);
    }

    public void ClearTracking() => ChangeTracker.Clear();
}
