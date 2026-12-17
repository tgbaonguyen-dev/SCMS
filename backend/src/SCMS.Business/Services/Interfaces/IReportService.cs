using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Reporting;

namespace SCMS.Business.Services.Interfaces;

public interface IReportService
{
    Task<DashboardDto> GetDashboardAsync(CancellationToken ct = default);
    Task<PagedResult<ActiveMembershipDto>> GetActiveMembershipsAsync(int page, CancellationToken ct = default);
    Task<PagedResult<PurchasedMembershipDto>> GetPurchasedMembershipsAsync(int page, CancellationToken ct = default);
    Task<CashSummaryDto> GetMyCashAsync(CancellationToken ct = default);
    Task<MembersReportDto> GetMembersAsync(DateOnly? fromDate, DateOnly? toDate,
        string? status, CancellationToken ct = default);
    Task<ClassesReportDto> GetClassesAsync(DateOnly? fromDate, DateOnly? toDate,
        int? sportId, int? courseId, int? coachId, string? status, CancellationToken ct = default);
    Task<RevenueReportDto> GetRevenueAsync(DateOnly? fromDate, DateOnly? toDate,
        string? groupBy, string? orderType, string? method, int? collectedBy, CancellationToken ct = default);
    Task<AttendanceReportDto> GetAttendanceAsync(DateOnly? fromDate, DateOnly? toDate,
        int? classId, int? sportId, int? courseId, int? coachId, CancellationToken ct = default);
    Task<ReportExportDto> ExportAsync(string reportType, string format,
        DateOnly? fromDate, DateOnly? toDate, string? groupBy, string? orderType,
        string? method, int? collectedBy, int? sportId, int? courseId,
        int? classId, int? coachId, string? status, CancellationToken ct = default);
}
