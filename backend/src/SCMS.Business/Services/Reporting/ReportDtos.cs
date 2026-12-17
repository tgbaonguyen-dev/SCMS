namespace SCMS.Business.Services.Reporting;

public sealed record ReportPeriodDto(DateOnly Date, long GrossAmount, long RefundedAmount, long NetAmount);
public sealed record ReportGroupDto(string Key, long Amount);
public sealed record ReportCollectorDto(int UserId, string Name, DateOnly Date, long Amount);
public sealed record ReportPlanRevenueDto(string PlanName, int OrderCount, int RenewalCount, long Amount);
public sealed record ReportSportRevenueDto(string SportName, int OrderCount, long Amount);

public sealed record RevenueReportDto(
    DateOnly FromDate, DateOnly ToDate, string GroupBy, long GrossAmount, long RefundedAmount,
    long NetAmount, IReadOnlyList<ReportPeriodDto> Periods, IReadOnlyList<ReportGroupDto> ByOrderType,
    IReadOnlyList<ReportGroupDto> ByMethod, IReadOnlyList<ReportCollectorDto> CashByCollector,
    IReadOnlyList<ReportPlanRevenueDto>? ByMembershipPlan = null,
    IReadOnlyList<ReportSportRevenueDto>? BySport = null,
    IReadOnlyList<ReportGroupDto>? NetByOrderType = null,
    IReadOnlyList<ReportGroupDto>? NetByMethod = null);

public sealed record ClassReportItemDto(
    int ClassId, string Name, string Status, int Capacity, int EnrolledCount,
    double OccupancyRate, bool IsLowEnrollment, int UnrecordedSessions,
    int StandardSessions, int ActualSessions, int CompletedSessions,
    double? AverageClassRating, double? AverageCoachRating,
    string? SportName = null, string? CoachName = null);

public sealed record ClassesReportDto(DateOnly FromDate, DateOnly ToDate,
    double AverageOccupancyRate, IReadOnlyList<ClassReportItemDto> Classes);

public sealed record AttendanceClassDto(int ClassId, string ClassName, int Present, int Late,
    int Absent, double AttendanceRate, string? SportName = null, string? CoachName = null);

public sealed record AttendanceReportDto(DateOnly FromDate, DateOnly ToDate,
    int Present, int Late, int Absent, double AttendanceRate,
    IReadOnlyList<AttendanceClassDto> Classes);

public sealed record MemberCountByDayDto(DateOnly Date, int Count);
public sealed record ExpiringMemberDto(int MembershipId, int MemberId, string MemberName, DateOnly EndDate, bool HasRenewal);

public sealed record MembersReportDto(DateOnly FromDate, DateOnly ToDate,
    int NewMemberCount, int ActiveMembershipCount, IReadOnlyList<ExpiringMemberDto> ExpiringMemberships,
    int CheckInCount, IReadOnlyList<MemberCountByDayDto> NewMembersByDay,
    IReadOnlyList<MemberCountByDayDto> CheckInsByDay);

public sealed record CashSummaryItemDto(int PaymentId, int OrderId, string OrderCode,
    long Amount, DateTime ReceivedAt,
    string? MemberName = null, string? MemberCode = null, string? ItemDescription = null,
    int? InvoiceId = null, string? InvoiceCode = null, string? PaymentNote = null);

public sealed record CashSummaryDto(DateOnly Date, long TotalAmount, IReadOnlyList<CashSummaryItemDto> Items);

public sealed record ActiveMembershipDto(int Id, string? MemberCode, string MemberName,
    string PlanName, DateOnly StartDate, DateOnly EndDate);

public sealed record PurchasedMembershipDto(int Id, string? MemberCode, string MemberName,
    string PlanName, DateOnly StartDate, DateOnly EndDate, DateOnly PurchasedOn, string Status);

public sealed record DashboardClassDto(int Id, string Name, string Status, int EnrolledCount, int Capacity);

public sealed record DashboardDto(DateOnly Date, int NewMembersThisMonth, int MembershipsPurchasedThisMonth,
    int ActiveMemberships, int ExpiringMemberships, int CheckInsToday,
    int ActiveClasses, double AverageOccupancyRate, long RevenueToday,
    long RevenueThisMonth, int OrdersNeedingReview, double AttendanceRateLast30Days,
    IReadOnlyList<DashboardClassDto> ClassOccupancy);
