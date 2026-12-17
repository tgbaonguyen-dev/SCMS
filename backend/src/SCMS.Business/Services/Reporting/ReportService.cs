using SCMS.Business.Common.Auth;
using SCMS.Business.Common.Exceptions;
using SCMS.Business.Common.Pagination;
using SCMS.Business.Common.Time;
using SCMS.Business.Services.Interfaces;
using SCMS.Data.Repositories.Identity;
using SCMS.Data.Repositories.Reporting;
using SCMS.Domain.Entities;
using SCMS.Domain.Enums;

namespace SCMS.Business.Services.Reporting;

public sealed class ReportService : IReportService
{
    private readonly ReportingRepository _reports;
    private readonly AccountRepository _accounts;
    private readonly ICurrentUserAccessor _currentUser;

    public ReportService(ReportingRepository reports, AccountRepository accounts, ICurrentUserAccessor currentUser)
    {
        _reports = reports;
        _accounts = accounts;
        _currentUser = currentUser;
    }

    public async Task<DashboardDto> GetDashboardAsync(CancellationToken ct = default)
    {
        EnsureManager();
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        DateOnly monthStart = new(today.Year, today.Month, 1);
        MembersReportDto members = await GetMembersAsync(monthStart, today, null, ct);
        var classes = await _reports.GetActiveClassOccupancyAsync(ct);
        RevenueReportDto monthRevenue = await GetRevenueAsync(monthStart, today, null, null, null, null, ct);
        RevenueReportDto todayRevenue = await GetRevenueAsync(today, today, null, null, null, null, ct);
        AttendanceReportDto attendance = await GetAttendanceAsync(today.AddDays(-29), today,
            null, null, null, null, ct);
        int needsReview = await _reports.CountNeedsReviewAsync(ct);
        int purchased = monthRevenue.ByMembershipPlan?.Sum(plan => plan.OrderCount) ?? 0;
        return new DashboardDto(today, members.NewMemberCount, purchased, members.ActiveMembershipCount,
            members.ExpiringMemberships.Count, members.CheckInsByDay
                .Where(item => item.Date == today).Sum(item => item.Count),
            classes.Count, classes.Count == 0 ? 0 : classes.Average(c => (double)c.EnrolledCount / c.Capacity),
            todayRevenue.NetAmount, monthRevenue.NetAmount,
            needsReview, attendance.AttendanceRate,
            classes.Select(c => new DashboardClassDto(c.Id, c.Name, c.Status, c.EnrolledCount, c.Capacity)).ToList());
    }

    public async Task<PagedResult<ActiveMembershipDto>> GetActiveMembershipsAsync(int page, CancellationToken ct = default)
    {
        EnsureManager();
        const int pageSize = 5;
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        int total = await _reports.CountActiveMembershipsAsync(today, ct);
        page = Math.Clamp(page, 1, Math.Max(1, (total + pageSize - 1) / pageSize));
        var rows = await _reports.GetActiveMembershipsAsync(today, (page - 1) * pageSize, pageSize, ct);
        return new PagedResult<ActiveMembershipDto>(rows.Select(row => new ActiveMembershipDto(
            row.Id, row.MemberCode, row.MemberName, row.PlanName, row.StartDate, row.EndDate)).ToList(),
            page, pageSize, total);
    }

    public async Task<PagedResult<PurchasedMembershipDto>> GetPurchasedMembershipsAsync(int page, CancellationToken ct = default)
    {
        EnsureManager();
        const int pageSize = 5;
        page = Math.Clamp(page, 1, int.MaxValue / pageSize);
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        var (rows, total) = await _reports.GetPurchasedMembershipsAsync(
            ScheduleTimeHelper.VietnamDayStartUtc(new DateOnly(today.Year, today.Month, 1)),
            ScheduleTimeHelper.VietnamDayEndExclusiveUtc(today), (page - 1) * pageSize, pageSize, ct);
        return new PagedResult<PurchasedMembershipDto>(rows.Select(row => new PurchasedMembershipDto(
            row.Id, row.MemberCode, row.MemberName, row.PlanName, row.StartDate, row.EndDate,
            ScheduleTimeHelper.ToVietnamDate(row.PurchasedAt), row.Status)).ToList(), page, pageSize, total);
    }

    public async Task<CashSummaryDto> GetMyCashAsync(CancellationToken ct = default)
    {
        await EnsurePermissionAsync("report.cash_own", ct);
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        List<OwnCashRow> rows = await _reports.GetOwnCashAsync(_currentUser.UserId,
            ScheduleTimeHelper.VietnamDayStartUtc(today), ScheduleTimeHelper.VietnamDayEndExclusiveUtc(today), ct);
        return new CashSummaryDto(today, rows.Sum(row => row.Amount), rows.Select(row =>
            new CashSummaryItemDto(
                row.PaymentId, row.OrderId, row.OrderCode, row.Amount, row.ReceivedAt,
                row.MemberName, row.MemberCode, row.ItemDescription,
                row.InvoiceId, row.InvoiceCode, row.PaymentNote)).ToList());
    }

    public async Task<MembersReportDto> GetMembersAsync(DateOnly? fromDate, DateOnly? toDate,
        string? status, CancellationToken ct = default)
    {
        EnsureManager();
        if (status != null && status != MembershipStatuses.Active &&
            status != MembershipStatuses.PendingStart && status != MembershipStatuses.Expired)
        {
            throw new BusinessException("Trạng thái gói phải là ACTIVE, PENDING_START hoặc EXPIRED.");
        }

        var (from, to) = NormalizeDates(fromDate, toDate);
        DateTime fromUtc = ScheduleTimeHelper.VietnamDayStartUtc(from);
        DateTime toUtc = ScheduleTimeHelper.VietnamDayEndExclusiveUtc(to);
        List<MemberDailyRow> newMembers = await _reports.GetNewMembersAsync(fromUtc, toUtc, status, ct);
        List<MemberDailyRow> checkIns = await _reports.GetCheckInsAsync(fromUtc, toUtc, status, ct);
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        bool includeActive = status is null or MembershipStatuses.Active;
        int active = includeActive ? await _reports.CountActiveMembershipsAsync(today, ct) : 0;
        int reminderDays = 7;
        if (includeActive)
        {
            Dictionary<string, string> settings = await _accounts.GetSettingsAsync(ct);
            if (settings.TryGetValue("membership.expiry_reminder_days", out string? raw) &&
                int.TryParse(raw, System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out int parsed) &&
                parsed >= 1)
            {
                reminderDays = parsed;
            }
        }

        List<ExpiringMembershipRow> expiring = includeActive
            ? await _reports.GetExpiringMembershipsAsync(today, reminderDays, ct)
            : [];
        return new MembersReportDto(from, to, newMembers.Count, active,
            expiring.Select(item => new ExpiringMemberDto(item.MembershipId, item.MemberId,
                item.MemberName, item.EndDate, item.HasRenewal)).ToList(), checkIns.Count,
            CountByDay(newMembers), CountByDay(checkIns));
    }

    public async Task<ClassesReportDto> GetClassesAsync(DateOnly? fromDate, DateOnly? toDate,
        int? sportId, int? courseId, int? coachId, string? status, CancellationToken ct = default)
    {
        await EnsurePermissionAsync("report.class", ct);
        var (from, to) = NormalizeDates(fromDate, toDate);
        int? effectiveCoach = _currentUser.RoleCode == RoleCodes.Coach ? _currentUser.UserId : coachId;
        List<ClassReportRow> rows = await _reports.GetClassesAsync(
            from, to, sportId, courseId, effectiveCoach, status, ct);
        // H10 (UC48): Hide class/coach average ratings from coaches when review count is below training.coach_rating_min_reviews.
        int minReviewsForCoach = 0;
        if (_currentUser.RoleCode == RoleCodes.Coach)
        {
            Dictionary<string, string> settings = await _accounts.GetSettingsAsync(ct);
            minReviewsForCoach = settings.TryGetValue("training.coach_rating_min_reviews", out string? raw) &&
                                 int.TryParse(raw, out int parsed) && parsed > 0
                ? parsed
                : 3;
        }
        List<ClassReportItemDto> items = rows.Select(row =>
        {
            bool hideRatings = _currentUser.RoleCode == RoleCodes.Coach && row.ReviewCount < minReviewsForCoach;
            return new ClassReportItemDto(
                row.Id, row.Name, row.Status, row.Capacity, row.EnrolledCount,
                row.Capacity == 0 ? 0 : (double)row.EnrolledCount / row.Capacity,
                (row.Status == ClassStatuses.Open || row.Status == ClassStatuses.Ongoing) &&
                    row.MinCapacity.HasValue && row.EnrolledCount < row.MinCapacity.Value,
                row.UnrecordedSessionCount, row.StandardSessions, row.ActualSessions, row.CompletedSessions,
                hideRatings ? null : row.AverageClassRating,
                hideRatings ? null : row.AverageCoachRating,
                row.SportName, row.CoachName);
        }).ToList();
        return new ClassesReportDto(from, to,
            items.Count == 0 ? 0 : items.Average(item => item.OccupancyRate), items);
    }

    public async Task<RevenueReportDto> GetRevenueAsync(DateOnly? fromDate, DateOnly? toDate,
        string? groupBy, string? orderType, string? method, int? collectedBy, CancellationToken ct = default)
    {
        await EnsurePermissionAsync("report.revenue", ct);
        var (from, to) = NormalizeDates(fromDate, toDate);
        string period = string.IsNullOrWhiteSpace(groupBy) ? "day" : groupBy.ToLowerInvariant();
        if (period is not ("day" or "month"))
        {
            throw new BusinessException("Kỳ báo cáo phải là day hoặc month.");
        }

        if (orderType != null && orderType != OrderTypes.Membership && orderType != OrderTypes.Class)
        {
            throw new BusinessException("Loại doanh thu không hợp lệ.");
        }

        if (method != null && method is not ("CASH" or "VIETQR"))
        {
            throw new BusinessException("Phương thức thanh toán không hợp lệ.");
        }

        List<RevenuePaymentRow> payments = await _reports.GetRevenuePaymentsAsync(
            ScheduleTimeHelper.VietnamDayStartUtc(from), ScheduleTimeHelper.VietnamDayEndExclusiveUtc(to),
            orderType, method, collectedBy, ct);
        List<RevenueRefundRow> refunds = await _reports.GetRefundsAsync(from, to, ct);
        refunds = refunds.Where(row =>
            (orderType == null || row.OrderType == orderType ||
             (orderType == OrderTypes.Class && row.OrderType == OrderTypes.ClassDifference)) &&
            (method == null || row.Method == method) &&
            (!collectedBy.HasValue || row.CollectedBy == collectedBy.Value)).ToList();
        var grossByPeriod = payments.GroupBy(row => PeriodDate(ScheduleTimeHelper.ToVietnamDate(row.ReceivedAt), period))
            .ToDictionary(group => group.Key, group => group.Sum(row => row.Amount));
        var refundByPeriod = refunds.GroupBy(row => PeriodDate(row.TransferDate, period))
            .ToDictionary(group => group.Key, group => group.Sum(row => row.Amount));
        List<ReportPeriodDto> periods = grossByPeriod.Keys.Union(refundByPeriod.Keys)
            .OrderBy(date => date)
            .Select(date =>
            {
                long gross = grossByPeriod.GetValueOrDefault(date);
                long refunded = refundByPeriod.GetValueOrDefault(date);
                return new ReportPeriodDto(date, gross, refunded, gross - refunded);
            }).ToList();
        long grossAmount = payments.Sum(row => row.Amount);
        long refundedAmount = refunds.Sum(row => row.Amount);
        List<ReportPlanRevenueDto> byMembershipPlan = payments
            .Where(row => row.OrderType == OrderTypes.Membership && !string.IsNullOrWhiteSpace(row.PlanName))
            .GroupBy(row => row.PlanName!)
            .Select(group => new ReportPlanRevenueDto(
                group.Key,
                group.Select(r => r.OrderId).Distinct().Count(),
                group.Where(r => r.IsRenewal).Select(r => r.OrderId).Distinct().Count(),
                group.Sum(r => r.Amount)))
            .OrderByDescending(item => item.Amount)
            .ToList();

        List<ReportSportRevenueDto> bySport = payments
            .Where(row => row.OrderType != OrderTypes.Membership && !string.IsNullOrWhiteSpace(row.SportName))
            .GroupBy(row => row.SportName!)
            .Select(group => new ReportSportRevenueDto(
                group.Key,
                group.Select(r => r.OrderId).Distinct().Count(),
                group.Sum(r => r.Amount)))
            .OrderByDescending(item => item.Amount)
            .ToList();

        // Refunds can fall in a different period from the original payment.
        var netEntries = payments.Select(row => new { row.OrderType, row.Method, row.Amount })
            .Concat(refunds.Select(row => new
            {
                OrderType = row.OrderType ?? "UNKNOWN",
                Method = row.Method ?? "UNKNOWN",
                Amount = -row.Amount
            })).ToList();
        var netByOrderType = netEntries
            .GroupBy(row => row.OrderType == OrderTypes.ClassDifference ? OrderTypes.Class : row.OrderType)
            .Select(group => new ReportGroupDto(group.Key, group.Sum(row => row.Amount)))
            .OrderBy(item => item.Key).ToList();
        var netByMethod = netEntries.GroupBy(row => row.Method)
            .Select(group => new ReportGroupDto(group.Key, group.Sum(row => row.Amount)))
            .OrderBy(item => item.Key).ToList();

        return new RevenueReportDto(from, to, period, grossAmount, refundedAmount,
            grossAmount - refundedAmount, periods,
            payments.GroupBy(row => row.OrderType == OrderTypes.Membership ? "MEMBERSHIP" : "CLASS")
                .Select(group => new ReportGroupDto(group.Key, group.Sum(row => row.Amount)))
                .OrderBy(item => item.Key).ToList(),
            payments.GroupBy(row => row.Method)
                .Select(group => new ReportGroupDto(group.Key, group.Sum(row => row.Amount)))
                .OrderBy(item => item.Key).ToList(),
            payments.Where(row => row.Method == "CASH" && row.CollectedBy.HasValue)
                .GroupBy(row => new
                {
                    UserId = row.CollectedBy!.Value,
                    Name = row.CollectorName ?? string.Empty,
                    Date = ScheduleTimeHelper.ToVietnamDate(row.ReceivedAt)
                })
                .Select(group => new ReportCollectorDto(group.Key.UserId, group.Key.Name, group.Key.Date,
                    group.Sum(row => row.Amount))).OrderBy(item => item.Date).ThenBy(item => item.UserId).ToList(),
            byMembershipPlan,
            bySport, netByOrderType, netByMethod);
    }

    public async Task<AttendanceReportDto> GetAttendanceAsync(DateOnly? fromDate, DateOnly? toDate,
        int? classId, int? sportId, int? courseId, int? coachId, CancellationToken ct = default)
    {
        await EnsurePermissionAsync("report.class", ct);
        var (from, to) = NormalizeDates(fromDate, toDate);
        int? effectiveCoach = _currentUser.RoleCode == RoleCodes.Coach ? _currentUser.UserId : coachId;
        List<AttendanceReportRow> rows = await _reports.GetAttendanceAsync(
            ScheduleTimeHelper.VietnamDayStartUtc(from), ScheduleTimeHelper.VietnamDayEndExclusiveUtc(to),
            classId, sportId, courseId, effectiveCoach, ct);
        int present = rows.Count(row => row.Status == AttendanceStatuses.Present);
        int late = rows.Count(row => row.Status == AttendanceStatuses.Late);
        int absent = rows.Count(row => row.Status == AttendanceStatuses.Absent);
        List<AttendanceClassDto> classes = rows.GroupBy(row => new { row.ClassId, row.ClassName, row.SportName, row.CoachName })
            .Select(group =>
            {
                int groupPresent = group.Count(row => row.Status == AttendanceStatuses.Present);
                int groupLate = group.Count(row => row.Status == AttendanceStatuses.Late);
                int groupAbsent = group.Count(row => row.Status == AttendanceStatuses.Absent);
                int total = groupPresent + groupLate + groupAbsent;
                return new AttendanceClassDto(group.Key.ClassId, group.Key.ClassName,
                    groupPresent, groupLate, groupAbsent,
                    total == 0 ? 0 : (double)(groupPresent + groupLate) / total,
                    group.Key.SportName, group.Key.CoachName);
            }).OrderBy(item => item.ClassId).ToList();
        int denominator = present + late + absent;
        return new AttendanceReportDto(from, to, present, late, absent,
            denominator == 0 ? 0 : (double)(present + late) / denominator, classes);
    }

    public async Task<ReportExportDto> ExportAsync(string reportType, string format,
        DateOnly? fromDate, DateOnly? toDate, string? groupBy, string? orderType,
        string? method, int? collectedBy, int? sportId, int? courseId,
        int? classId, int? coachId, string? status, CancellationToken ct = default)
    {
        string normalized = format.ToLowerInvariant();
        if (normalized is not ("xlsx" or "pdf"))
        {
            throw new BusinessException("Định dạng xuất phải là xlsx hoặc pdf.");
        }

        string title;
        DateOnly from;
        DateOnly to;
        List<ReportTable> tables;
        switch (reportType.ToLowerInvariant())
        {
            case "revenue":
                {
                    RevenueReportDto report = await GetRevenueAsync(fromDate, toDate,
                        groupBy, orderType, method, collectedBy, ct);
                    if (report.Periods.Count == 0)
                    {
                        throw new BusinessException("Không có dữ liệu trong khoảng đã chọn.");
                    }

                    title = "Báo cáo doanh thu";
                    from = report.FromDate;
                    to = report.ToDate;
                    tables =
                    [
                        new ReportTable("Tổng hợp", ["Doanh thu", "Đã hoàn", "Doanh thu thuần"],
                        Rows([report.GrossAmount, report.RefundedAmount, report.NetAmount])),
                    new ReportTable("Theo kỳ", [report.GroupBy == "month" ? "Tháng" : "Ngày", "Doanh thu", "Đã hoàn", "Thuần"],
                        MapRows(report.Periods, item => [report.GroupBy == "month" ? item.Date.ToString("MM/yyyy") : item.Date, item.GrossAmount,
                            item.RefundedAmount, item.NetAmount])),
                    new ReportTable("Theo loại", ["Loại", "Doanh thu thuần"],
                        MapRows(report.NetByOrderType ?? [], item => [Label(item.Key), item.Amount])),
                    new ReportTable("Phương thức", ["Phương thức", "Doanh thu thuần"],
                        MapRows(report.NetByMethod ?? [], item => [Label(item.Key), item.Amount])),
                    new ReportTable("Theo môn học", ["Môn học", "Số đơn", "Thu trước hoàn"],
                        MapRows(report.BySport ?? [], item => [item.SportName, item.OrderCount, item.Amount])),
                    new ReportTable("Theo gói thành viên", ["Gói thành viên", "Số đơn", "Gia hạn", "Thu trước hoàn"],
                        MapRows(report.ByMembershipPlan ?? [], item => [item.PlanName, item.OrderCount,
                            item.RenewalCount, item.Amount])),
                    new ReportTable("Tiền mặt theo người thu", ["Ngày", "Mã nhân viên", "Người thu", "Tiền mặt"],
                        MapRows(report.CashByCollector, item => [item.Date, item.UserId,
                            item.Name, item.Amount]))
                    ];
                    break;
                }
            case "classes":
                {
                    ClassesReportDto report = await GetClassesAsync(fromDate, toDate,
                        sportId, courseId, coachId, status, ct);
                    if (report.Classes.Count == 0)
                    {
                        throw new BusinessException("Không có dữ liệu trong khoảng đã chọn.");
                    }

                    title = "Báo cáo lớp";
                    from = report.FromDate;
                    to = report.ToDate;
                    tables =
                    [
                        new ReportTable("Lớp", ["Mã lớp", "Tên lớp", "Môn học", "HLV", "Trạng thái", "Sức chứa", "Ghi danh",
                            "Lấp đầy", "Ít người", "Buổi chuẩn", "Buổi thực tế", "Đã học",
                            "Buổi thiếu kết quả", "Đánh giá lớp", "Đánh giá HLV"],
                        MapRows(report.Classes, item => [item.ClassId, item.Name, item.SportName ?? string.Empty,
                            item.CoachName ?? string.Empty, Label(item.Status), item.Capacity, item.EnrolledCount,
                            item.OccupancyRate, item.IsLowEnrollment ? "Có" : "Không", item.StandardSessions, item.ActualSessions,
                            item.CompletedSessions, item.UnrecordedSessions,
                            item.AverageClassRating, item.AverageCoachRating]))
                    ];
                    break;
                }
            case "members":
                {
                    MembersReportDto report = await GetMembersAsync(fromDate, toDate, status, ct);
                    if (report.NewMemberCount == 0 && report.CheckInCount == 0 &&
                        report.ActiveMembershipCount == 0 && report.ExpiringMemberships.Count == 0)
                    {
                        throw new BusinessException("Không có dữ liệu trong khoảng đã chọn.");
                    }

                    title = "Báo cáo thành viên";
                    from = report.FromDate;
                    to = report.ToDate;
                    tables =
                    [
                        new ReportTable("Tổng hợp", ["Học viên mới", "Gói hiệu lực", "Sắp hết hạn", "Lượt vào"],
                        Rows([report.NewMemberCount, report.ActiveMembershipCount,
                            report.ExpiringMemberships.Count, report.CheckInCount])),
                    new ReportTable("Học viên mới", ["Ngày", "Số lượng"],
                        MapRows(report.NewMembersByDay, item => [item.Date, item.Count])),
                    new ReportTable("Lượt vào", ["Ngày", "Số lượt"],
                        MapRows(report.CheckInsByDay, item => [item.Date, item.Count])),
                    new ReportTable("Gói sắp hết hạn", ["Mã gói", "Mã học viên", "Học viên", "Hết kỳ", "Đã gia hạn"],
                        MapRows(report.ExpiringMemberships, item => [item.MembershipId, item.MemberId,
                            item.MemberName, item.EndDate, item.HasRenewal ? "Có" : "Chưa"]))
                    ];
                    break;
                }
            case "attendance":
                {
                    AttendanceReportDto report = await GetAttendanceAsync(fromDate, toDate,
                        classId, sportId, courseId, coachId, ct);
                    if (report.Classes.Count == 0)
                    {
                        throw new BusinessException("Không có dữ liệu trong khoảng đã chọn.");
                    }

                    title = "Báo cáo điểm danh";
                    from = report.FromDate;
                    to = report.ToDate;
                    tables =
                    [
                        new ReportTable("Tổng hợp", ["Có mặt", "Đi trễ", "Vắng", "Tỷ lệ có mặt"],
                        Rows([report.Present, report.Late, report.Absent, report.AttendanceRate])),
                    new ReportTable("Theo lớp", ["Mã lớp", "Lớp", "Môn học", "HLV", "Có mặt", "Đi trễ", "Vắng", "Tỷ lệ"],
                        MapRows(report.Classes, item => [item.ClassId, item.ClassName,
                            item.SportName ?? string.Empty, item.CoachName ?? string.Empty,
                            item.Present, item.Late, item.Absent, item.AttendanceRate]))
                    ];
                    break;
                }
            default:
                throw new BusinessException("Nhóm báo cáo không hợp lệ.");
        }

        AccountIdentity? identity = await _accounts.GetIdentityAsync(_currentUser.UserId, ct);
        string exporter = identity?.FullName ?? _currentUser.UserId.ToString();
        var labels = new List<string> { $"{from:dd/MM/yyyy}–{to:dd/MM/yyyy}" };
        string type = reportType.ToLowerInvariant();
        if (type == "revenue")
        {
            labels.Add(groupBy == "month" ? "Theo tháng" : "Theo ngày");
            if (orderType != null) labels.Add(Label(orderType));
            if (method != null) labels.Add(Label(method));
            if (collectedBy.HasValue) labels.Add($"Mã người thu {collectedBy}");
        }
        if (type is "attendance" or "classes")
        {
            if (sportId.HasValue) labels.Add($"Mã môn {sportId}");
            if (courseId.HasValue) labels.Add($"Mã khóa {courseId}");
            if (type == "attendance" && classId.HasValue) labels.Add($"Mã lớp {classId}");
            if (coachId.HasValue && _currentUser.RoleCode != RoleCodes.Coach) labels.Add($"Mã HLV {coachId}");
        }
        if (status != null && type is "members" or "classes") labels.Add(Label(status));
        string filters = string.Join(" · ", labels);
        DateTime exportedAt = DateTime.UtcNow;
        byte[] bytes = normalized == "xlsx"
            ? ReportFileRenderer.RenderExcel(title, filters, exporter, exportedAt, tables)
            : ReportFileRenderer.RenderPdf(title, filters, exporter, exportedAt, tables);
        string contentType = normalized == "xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/pdf";
        return new ReportExportDto(bytes, contentType,
            $"report-{reportType.ToLowerInvariant()}-{exportedAt.AddHours(7):yyyyMMdd}.{normalized}");
    }

    private static string Label(string code) => code switch
    {
        "OPEN" => "Đang tuyển",
        "ONGOING" => "Đang học",
        "FINISHED" => "Đã kết thúc",
        "CANCELLED" => "Đã hủy",
        "DRAFT" => "Bản nháp",
        "ACTIVE" => "Đang sử dụng",
        "PENDING_START" => "Chờ hiệu lực",
        "EXPIRED" => "Hết hạn",
        "MEMBERSHIP" => "Gói thành viên",
        "CLASS" => "Học phí",
        "CLASS_DIFFERENCE" => "Chênh lệch học phí",
        "CASH" => "Tiền mặt",
        "VIETQR" => "VietQR",
        "UNKNOWN" => "Chưa xác định",
        _ => code
    };

    private static IReadOnlyList<IReadOnlyList<object?>> Rows(params object?[][] rows) => rows;

    private static IReadOnlyList<IReadOnlyList<object?>> MapRows<T>(IEnumerable<T> items,
        Func<T, object?[]> map) => items.Select(item => (IReadOnlyList<object?>)map(item)).ToList();

    private static (DateOnly From, DateOnly To) NormalizeDates(DateOnly? fromDate, DateOnly? toDate)
    {
        DateOnly today = ScheduleTimeHelper.TodayVietnam();
        DateOnly from = fromDate ?? new DateOnly(today.Year, today.Month, 1);
        DateOnly to = toDate ?? today;
        if (from > to || to.DayNumber - from.DayNumber > 366)
        {
            throw new BusinessException("Khoảng ngày phải hợp lệ và không quá 366 ngày.");
        }

        return (from, to);
    }

    private static DateOnly PeriodDate(DateOnly date, string groupBy)
        => groupBy == "month" ? new DateOnly(date.Year, date.Month, 1) : date;

    private static List<MemberCountByDayDto> CountByDay(List<MemberDailyRow> rows)
    {
        return rows.GroupBy(row => ScheduleTimeHelper.ToVietnamDate(row.At))
            .OrderBy(group => group.Key)
            .Select(group => new MemberCountByDayDto(group.Key, group.Count())).ToList();
    }

    private void EnsureManager()
    {
        if (_currentUser.RoleCode != RoleCodes.Manager)
        {
            throw new ForbiddenException();
        }
    }

    private async Task EnsurePermissionAsync(string code, CancellationToken ct)
    {
        if (_currentUser.RoleCode == RoleCodes.Manager)
        {
            return;
        }

        AccountIdentity? identity = await _accounts.GetIdentityAsync(_currentUser.UserId, ct);
        if (identity == null)
        {
            throw new ForbiddenException();
        }

        string[] permissions = await _accounts.GetPermissionsAsync(identity.RoleId, identity.RoleCode, ct);
        if (!permissions.Contains(code, StringComparer.Ordinal))
        {
            throw new ForbiddenException();
        }
    }
}
