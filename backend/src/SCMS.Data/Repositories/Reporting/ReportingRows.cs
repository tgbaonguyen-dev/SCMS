namespace SCMS.Data.Repositories.Reporting;

public sealed record RevenuePaymentRow(DateTime ReceivedAt, long Amount, string Method,
    string OrderType, int? CollectedBy, string? CollectorName, int OrderId,
    string? PlanName = null, bool IsRenewal = false, string? SportName = null);

public sealed record RevenueRefundRow(DateOnly TransferDate, long Amount, string? OrderType,
    string? Method, int? CollectedBy);

public sealed record ClassReportRow(int Id, string Name, int SportId, int CourseId, int CoachId,
    string Status, short Capacity, short? MinCapacity, int EnrolledCount,
    int StandardSessions, int ActualSessions, int CompletedSessions,
    int UnrecordedSessionCount, double? AverageClassRating, double? AverageCoachRating,
    string? SportName = null, string? CoachName = null, int ReviewCount = 0);

public sealed record AttendanceReportRow(int ClassId, string ClassName, string Status,
    string? SportName = null, string? CoachName = null);

public sealed record MemberDailyRow(DateTime At);

public sealed record ExpiringMembershipRow(int MembershipId, int MemberId, string MemberName,
    DateOnly EndDate, bool HasRenewal);

public sealed record OwnCashRow(int PaymentId, int OrderId, string OrderCode, long Amount, DateTime ReceivedAt,
    string? MemberName = null, string? MemberCode = null, string? ItemDescription = null,
    int? InvoiceId = null, string? InvoiceCode = null, string? PaymentNote = null);
