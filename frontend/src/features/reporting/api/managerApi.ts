import {
  httpDownloadBlob,
  httpRequest,
  type BlobDownloadResult,
} from '@/lib/http/httpClient'
import type {
  AttendanceReportDto,
  AuditLogsQuery,
  ClassesReportDto,
  ManagerDashboardDto,
  MembersReportDto,
  PagedAuditLogsResponse,
  ReportDateRangeQuery,
  ReportExportFormat,
  ReportTabType,
  RevenueGroupBy,
  RevenueReportDto,
  SystemSettingItemDto,
  UpdateSystemSettingsRequest,
} from '../types/manager.types'

function normalizeJsonRecord(value: unknown): Record<string, unknown> | null {
  let parsed = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value) as unknown
    } catch {
      return null
    }
  }
  if (Array.isArray(parsed)) return { 'Danh sách': parsed }
  return parsed !== null && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
}

/* --- 10 Real Backend REST API Functions --- */

export async function getManagerDashboardApi(signal?: AbortSignal): Promise<ManagerDashboardDto> {
  const d = await httpRequest<{
    newMembersThisMonth: number
    activeMemberships: number
    expiringMemberships: number
    checkInsToday: number
    activeClasses: number
    averageOccupancyRate: number
    revenueToday: number
    revenueThisMonth: number
    ordersNeedingReview: number
    attendanceRateLast30Days: number
  }>('/api/reports/dashboard', { signal })
  return {
    newMembersThisMonth: d.newMembersThisMonth,
    activeMemberships: d.activeMemberships,
    expiringMemberships7Days: d.expiringMemberships,
    todayCheckIns: d.checkInsToday,
    openOrRunningClasses: d.activeClasses,
    avgClassFillRatePct: d.averageOccupancyRate * 100,
    todayRevenueVnd: d.revenueToday,
    monthRevenueVnd: d.revenueThisMonth,
    anomalyOrdersCount: d.ordersNeedingReview,
    avgAttendanceRate30DaysPct: d.attendanceRateLast30Days * 100,
    pendingActions: d.ordersNeedingReview
      ? [
          {
            id: 'payments',
            type: 'PAYMENT_EXCEPTION',
            title: 'Đơn cần xử lý',
            count: d.ordersNeedingReview,
            severity: 'warning',
            targetRoute: '/manager/needs-action',
          },
        ]
      : [],
    lowEnrollmentAlerts: [],
  }
}

type DailyCount = { date: string; count: number }
export async function getMembersReportApi(
  query: ReportDateRangeQuery & { status?: string },
  signal?: AbortSignal,
): Promise<MembersReportDto> {
  const d = await httpRequest<{
    newMemberCount: number
    activeMembershipCount: number
    checkInCount: number
    newMembersByDay: DailyCount[]
    checkInsByDay: DailyCount[]
    expiringMemberships: Array<{
      memberId: number
      memberName: string
      membershipId: number
      endDate: string
    }>
  }>('/api/reports/members', { signal, query: { ...query } })
  const newMembers = new Map(d.newMembersByDay.map((x) => [x.date, x.count]))
  const visits = new Map(d.checkInsByDay.map((x) => [x.date, x.count]))
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
  return {
    totalNewMembers: d.newMemberCount,
    activeMemberships: d.activeMembershipCount,
    totalCheckIns: d.checkInCount,
    expiringSoonCount: d.expiringMemberships.length,
    dailyTrend: [...new Set([...newMembers.keys(), ...visits.keys()])]
      .sort()
      .map((date) => ({
        date,
        newMembers: newMembers.get(date) ?? 0,
        checkIns: visits.get(date) ?? 0,
      })),
    expiringMemberships: d.expiringMemberships.map((m) => ({
      ...m,
      memberCode: String(m.memberId),
      planName: '—',
      daysLeft: (Date.parse(m.endDate) - Date.parse(today)) / 86400000,
    })),
  }
}
export async function getClassesReportApi(
  query: ReportDateRangeQuery & { sportId?: string; status?: string },
  signal?: AbortSignal,
): Promise<ClassesReportDto> {
  const d = await httpRequest<{
    averageOccupancyRate: number
    classes: Array<{
      classId: number
      name: string
      status: string
      enrolledCount: number
      capacity: number
      isLowEnrollment: boolean
      occupancyRate: number
      averageClassRating: number | null
      averageCoachRating: number | null
      unrecordedSessions: number
    }>
  }>('/api/reports/classes', { signal, query: { ...query } })
  return {
    totalClasses: d.classes.length,
    avgFillRatePct: d.averageOccupancyRate * 100,
    lowEnrollmentCount: d.classes.filter((c) => c.isLowEnrollment).length,
    missingResultSessionsCount: d.classes.reduce((n, c) => n + c.unrecordedSessions, 0),
    missingResultSessions: [],
    classes: d.classes.map((c) => ({
      ...c,
      className: c.name,
      sportName: '—',
      coachName: '—',
      maxStudents: c.capacity,
      fillRatePct: c.occupancyRate * 100,
      avgClassRating: c.averageClassRating,
      avgCoachRating: c.averageCoachRating,
    })),
  }
}
type AmountGroup = { key: string; amount: number }
export async function getRevenueReportApi(
  query: ReportDateRangeQuery & { groupBy?: RevenueGroupBy },
  signal?: AbortSignal,
): Promise<RevenueReportDto> {
  const d = await httpRequest<{
    grossAmount: number
    refundedAmount: number
    netAmount: number
    byOrderType: AmountGroup[]
    byMethod: AmountGroup[]
    periods: Array<{ date: string; grossAmount: number; refundedAmount: number; netAmount: number }>
    cashByCollector: Array<{ date: string; name: string; amount: number }>
    byMembershipPlan?: Array<{ planName: string; orderCount: number; renewalCount: number; amount: number }>
    bySport?: Array<{ sportName: string; orderCount: number; amount: number }>
  }>('/api/reports/revenue', { signal, query: { ...query } })
  const amount = (groups: AmountGroup[], key: string) =>
    groups.find((g) => g.key === key)?.amount ?? 0
  return {
    grossRevenueVnd: d.grossAmount,
    totalRefundedVnd: d.refundedAmount,
    netRevenueVnd: d.netAmount,
    membershipRevenueVnd: amount(d.byOrderType, 'MEMBERSHIP'),
    classRevenueVnd: amount(d.byOrderType, 'CLASS'),
    cashRevenueVnd: amount(d.byMethod, 'CASH'),
    vietQrRevenueVnd: amount(d.byMethod, 'VIETQR'),
    series: d.periods.map((p) => ({
      label: p.date,
      grossVnd: p.grossAmount,
      refundedVnd: p.refundedAmount,
      netVnd: p.netAmount,
    })),
    cashByCollector: d.cashByCollector.map((c) => ({
      date: c.date,
      collectorName: c.name,
      cashAmountVnd: c.amount,
    })),
    byMembershipPlan: (d.byMembershipPlan ?? []).map((p) => ({
      planName: p.planName,
      orderCount: p.orderCount,
      renewalCount: p.renewalCount,
      amountVnd: p.amount,
    })),
    bySport: (d.bySport ?? []).map((s) => ({
      sportName: s.sportName,
      orderCount: s.orderCount,
      amountVnd: s.amount,
    })),
  }
}
export async function getAttendanceReportApi(
  query: ReportDateRangeQuery & { classId?: string },
  signal?: AbortSignal,
): Promise<AttendanceReportDto> {
  type Counts = { present: number; late: number; absent: number; attendanceRate: number }
  const d = await httpRequest<
    Counts & { classes: Array<Counts & { classId: number; className: string }> }
  >('/api/reports/attendance', { signal, query: { ...query } })
  return {
    overallAttendanceRatePct: d.attendanceRate * 100,
    totalPresent: d.present,
    totalLate: d.late,
    totalAbsent: d.absent,
    byClass: d.classes.map((c) => ({
      ...c,
      sportName: '—',
      coachName: '—',
      presentCount: c.present,
      lateCount: c.late,
      absentCount: c.absent,
      attendanceRatePct: c.attendanceRate * 100,
    })),
  }
}

/** G15 Export — GET /api/reports/{reportType}/export?format=xlsx|pdf&fromDate=&toDate= */
export function exportReportFileApi(
  reportType: ReportTabType,
  format: ReportExportFormat,
  query: ReportDateRangeQuery & { groupBy?: RevenueGroupBy; classId?: string; status?: string },
  signal?: AbortSignal,
): Promise<BlobDownloadResult> {
  return httpDownloadBlob(`/api/reports/${encodeURIComponent(reportType)}/export`, {
    method: 'GET',
    auth: true,
    query: {
      format,
      ...query,
    },
    signal,
  })
}

export async function getAuditLogsApi(
  query: AuditLogsQuery = {},
  signal?: AbortSignal,
): Promise<PagedAuditLogsResponse> {
  const result = await httpRequest<PagedAuditLogsResponse>('/api/audit-logs', {
    method: 'GET',
    auth: true,
    query: { ...query },
    signal,
  })
  return {
    ...result,
    items: result.items.map((item) => ({
      ...item,
      oldValues: normalizeJsonRecord(item.oldValues),
      newValues: normalizeJsonRecord(item.newValues),
    })),
  }
}

export function getSystemSettingsApi(signal?: AbortSignal): Promise<SystemSettingItemDto[]> {
  return httpRequest<SystemSettingItemDto[]>('/api/system-settings', { method: 'GET', auth: true, signal })
}

export function updateSystemSettingsApi(
  payload: UpdateSystemSettingsRequest,
  signal?: AbortSignal,
): Promise<SystemSettingItemDto[]> {
  return httpRequest<SystemSettingItemDto[]>('/api/system-settings', {
    method: 'PUT',
    auth: true,
    body: payload,
    signal,
  })
}
