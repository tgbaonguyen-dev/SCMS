import {
  httpDownloadBlob,
  httpRequest,
  type BlobDownloadResult,
} from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import { todayIsoVn } from '@/utils/date'
import type {
  AttendanceReportDto,
  AttendanceReportQuery,
  AuditLogsQuery,
  ClassesReportDto,
  ClassesReportQuery,
  ManagerDashboardDto,
  MembersReportDto,
  MembersReportQuery,
  PagedAuditLogsResponse,
  ReportExportFormat,
  ReportExportQuery,
  ReportTabType,
  RevenueReportDto,
  RevenueReportQuery,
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

interface DashboardMembership {
  id: number
  memberCode: string | null
  memberName: string
  planName: string
  startDate: string
  endDate: string
  purchasedOn?: string
  status?: string
}

export type MembershipView = 'active-memberships' | 'purchased-memberships'

export function getDashboardMembershipsApi(view: MembershipView, page: number, signal: AbortSignal) {
  return httpRequest<PagedResult<DashboardMembership>>(`/api/reports/${view}?page=${page}`, { signal })
}

export async function getManagerDashboardApi(signal?: AbortSignal): Promise<ManagerDashboardDto> {
  const d = await httpRequest<{
    membershipsPurchasedThisMonth: number
    activeMemberships: number
    expiringMemberships: number
    checkInsToday: number
    activeClasses: number
    classOccupancy: ManagerDashboardDto['classOccupancy']
    averageOccupancyRate: number
    revenueToday: number
    revenueThisMonth: number
    ordersNeedingReview: number
    attendanceRateLast30Days: number
  }>('/api/reports/dashboard', { signal })
  return {
    membershipsPurchasedThisMonth: d.membershipsPurchasedThisMonth,
    activeMemberships: d.activeMemberships,
    expiringMemberships7Days: d.expiringMemberships,
    todayCheckIns: d.checkInsToday,
    openOrRunningClasses: d.activeClasses,
    classOccupancy: d.classOccupancy,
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
            title: 'Đơn chờ đối soát',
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
  query: MembersReportQuery,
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
      hasRenewal: boolean
      endDate: string
    }>
  }>('/api/reports/members', { signal, query: { ...query } })
  const newMembers = new Map(d.newMembersByDay.map((x) => [x.date, x.count]))
  const visits = new Map(d.checkInsByDay.map((x) => [x.date, x.count]))
  const today = todayIsoVn()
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
      membershipId: m.membershipId,
      memberId: m.memberId,
      memberName: m.memberName,
      endDate: m.endDate,
      hasRenewal: m.hasRenewal,
      daysLeft: Math.round((Date.parse(m.endDate) - Date.parse(today)) / 86400000),
    })),
  }
}
export async function getClassesReportApi(
  query: ClassesReportQuery,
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
      standardSessions: number
      actualSessions: number
      completedSessions: number
      unrecordedSessions: number
      sportName?: string | null
      coachName?: string | null
    }>
  }>('/api/reports/classes', { signal, query: { ...query } })
  return {
    totalClasses: d.classes.length,
    avgFillRatePct: d.averageOccupancyRate * 100,
    lowEnrollmentCount: d.classes.filter((c) => c.isLowEnrollment).length,
    missingResultSessionsCount: d.classes.reduce((n, c) => n + c.unrecordedSessions, 0),
    classes: d.classes.map((c) => ({
      ...c,
      className: c.name,
      sportName: c.sportName ?? null,
      coachName: c.coachName ?? null,
      maxStudents: c.capacity,
      fillRatePct: c.occupancyRate * 100,
      avgClassRating: c.averageClassRating,
      avgCoachRating: c.averageCoachRating,
    })),
  }
}
type AmountGroup = { key: string; amount: number }
export async function getRevenueReportApi(
  query: RevenueReportQuery,
  signal?: AbortSignal,
): Promise<RevenueReportDto> {
  const d = await httpRequest<{
    grossAmount: number
    refundedAmount: number
    netAmount: number
    netByOrderType?: AmountGroup[]
    netByMethod?: AmountGroup[]
    byMethod: AmountGroup[]
    periods: Array<{ date: string; grossAmount: number; refundedAmount: number; netAmount: number }>
    cashByCollector: Array<{ date: string; userId: number; name: string; amount: number }>
    byMembershipPlan?: Array<{ planName: string; orderCount: number; renewalCount: number; amount: number }>
    bySport?: Array<{ sportName: string; orderCount: number; amount: number }>
  }>('/api/reports/revenue', { signal, query: { ...query } })
  const amount = (groups: AmountGroup[], key: string) =>
    groups.find((g) => g.key === key)?.amount ?? 0
  return {
    grossRevenueVnd: d.grossAmount,
    totalRefundedVnd: d.refundedAmount,
    netRevenueVnd: d.netAmount,
    netBySource: d.netByOrderType && d.netByMethod ? {
      membership: amount(d.netByOrderType, 'MEMBERSHIP'),
      classes: amount(d.netByOrderType, 'CLASS'),
      cash: amount(d.netByMethod, 'CASH'),
      vietQr: amount(d.netByMethod, 'VIETQR'),
    } : null,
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
      collectorId: c.userId,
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
  query: AttendanceReportQuery,
  signal?: AbortSignal,
): Promise<AttendanceReportDto> {
  type Counts = { present: number; late: number; absent: number; attendanceRate: number }
  const d = await httpRequest<
    Counts & {
      classes: Array<
        Counts & {
          classId: number
          className: string
          sportName?: string | null
          coachName?: string | null
        }
      >
    }
  >('/api/reports/attendance', { signal, query: { ...query } })
  return {
    overallAttendanceRatePct: d.attendanceRate * 100,
    totalPresent: d.present,
    totalLate: d.late,
    totalAbsent: d.absent,
    byClass: d.classes.map((c) => ({
      classId: c.classId,
      className: c.className,
      sportName: c.sportName ?? null,
      coachName: c.coachName ?? null,
      presentCount: c.present,
      lateCount: c.late,
      absentCount: c.absent,
      attendanceRatePct: c.attendanceRate * 100,
    })),
  }
}

/**
 * Export — GET /api/reports/{reportType}/export?format=xlsx|pdf&...filters.
 * The server renders the file from the same service call as the on-screen report, so the caller
 * passes the same query object (see buildReportQuery) that produced the displayed data.
 */
export function exportReportFileApi(
  reportType: ReportTabType,
  format: ReportExportFormat,
  query: Partial<ReportExportQuery>,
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
