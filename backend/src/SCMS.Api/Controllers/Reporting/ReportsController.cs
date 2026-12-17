using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Services.Interfaces;
using SCMS.Business.Services.Reporting;
using SCMS.Domain.Entities;

namespace SCMS.Api.Controllers.Reporting;

[ApiController]
[Authorize]
[Route("api/reports")]
public sealed class ReportsController : ControllerBase
{
    private readonly IReportService _reports;

    public ReportsController(IReportService reports)
    {
        _reports = reports;
    }

    [HttpGet("dashboard")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<DashboardDto>> GetDashboard(CancellationToken ct)
        => Ok(await _reports.GetDashboardAsync(ct));

    [HttpGet("active-memberships")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<PagedResult<ActiveMembershipDto>>> GetActiveMemberships(
        CancellationToken ct, [FromQuery] int page = 1)
        => Ok(await _reports.GetActiveMembershipsAsync(page, ct));

    [HttpGet("purchased-memberships")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<PagedResult<PurchasedMembershipDto>>> GetPurchasedMemberships(
        CancellationToken ct, [FromQuery] int page = 1)
        => Ok(await _reports.GetPurchasedMembershipsAsync(page, ct));

    [HttpGet("cash-summary/me")]
    [Authorize(Roles = RoleCodes.Receptionist + "," + RoleCodes.Manager)]
    public async Task<ActionResult<CashSummaryDto>> GetMyCash(CancellationToken ct)
        => Ok(await _reports.GetMyCashAsync(ct));

    [HttpGet("members")]
    [Authorize(Roles = RoleCodes.Manager)]
    public async Task<ActionResult<MembersReportDto>> GetMembers(
        [FromQuery] DateOnly? fromDate, [FromQuery] DateOnly? toDate,
        [FromQuery] string? status, CancellationToken ct)
        => Ok(await _reports.GetMembersAsync(fromDate, toDate, status, ct));

    [HttpGet("classes")]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist + "," + RoleCodes.Coach)]
    public async Task<ActionResult<ClassesReportDto>> GetClasses(
        [FromQuery] DateOnly? fromDate, [FromQuery] DateOnly? toDate,
        [FromQuery] int? sportId, [FromQuery] int? courseId, [FromQuery] int? coachId,
        [FromQuery] string? status, CancellationToken ct)
        => Ok(await _reports.GetClassesAsync(fromDate, toDate, sportId, courseId, coachId, status, ct));

    [HttpGet("revenue")]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist)]
    public async Task<ActionResult<RevenueReportDto>> GetRevenue(
        [FromQuery] DateOnly? fromDate, [FromQuery] DateOnly? toDate,
        [FromQuery] string? groupBy, [FromQuery] string? orderType,
        [FromQuery] string? method, [FromQuery] int? collectedBy, CancellationToken ct)
        => Ok(await _reports.GetRevenueAsync(fromDate, toDate, groupBy, orderType, method, collectedBy, ct));

    [HttpGet("attendance")]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist + "," + RoleCodes.Coach)]
    public async Task<ActionResult<AttendanceReportDto>> GetAttendance(
        [FromQuery] DateOnly? fromDate, [FromQuery] DateOnly? toDate,
        [FromQuery] int? classId, [FromQuery] int? sportId,
        [FromQuery] int? courseId, [FromQuery] int? coachId, CancellationToken ct)
        => Ok(await _reports.GetAttendanceAsync(fromDate, toDate, classId, sportId, courseId, coachId, ct));

    [HttpGet("{reportType}/export")]
    [Authorize(Roles = RoleCodes.Manager + "," + RoleCodes.Receptionist + "," + RoleCodes.Coach)]
    public async Task<IActionResult> Export(string reportType, [FromQuery] string format,
        [FromQuery] DateOnly? fromDate, [FromQuery] DateOnly? toDate,
        [FromQuery] string? groupBy, [FromQuery] string? orderType,
        [FromQuery] string? method, [FromQuery] int? collectedBy,
        [FromQuery] int? sportId, [FromQuery] int? courseId,
        [FromQuery] int? classId, [FromQuery] int? coachId,
        [FromQuery] string? status, CancellationToken ct)
    {
        ReportExportDto file = await _reports.ExportAsync(reportType, format, fromDate, toDate,
            groupBy, orderType, method, collectedBy, sportId, courseId, classId, coachId, status, ct);
        return File(file.Content, file.ContentType, file.FileName);
    }
}
