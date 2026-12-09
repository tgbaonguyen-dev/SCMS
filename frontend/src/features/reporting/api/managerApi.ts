import { env } from '@/config/env'
import {
  ApiError,
  httpDownloadBlob,
  httpRequest,
  type BlobDownloadResult,
} from '@/lib/http/httpClient'
import type {
  AttendanceReportDto,
  AuditLogItemDto,
  AuditLogsQuery,
  ClassesReportDto,
  ManagerDashboardDto,
  MembersReportDto,
  OpeningHourEntry,
  PagedAuditLogsResponse,
  ReportDateRangeQuery,
  ReportExportFormat,
  ReportTabType,
  RevenueGroupBy,
  RevenueReportDto,
  SystemSettingItemDto,
  UpdateSystemSettingsRequest,
} from '../types/manager.types'

const STORAGE_KEYS = {
  SETTINGS: 'scms_system_settings_v1',
  OPENING_HOURS: 'scms_opening_hours_v1',
  AUDIT_LOGS: 'scms_audit_logs_v1',
} as const

export const DEFAULT_OPENING_HOURS: OpeningHourEntry[] = [
  { day: 1, open: '05:30', close: '22:00', closed: false },
  { day: 2, open: '05:30', close: '22:00', closed: false },
  { day: 3, open: '05:30', close: '22:00', closed: false },
  { day: 4, open: '05:30', close: '22:00', closed: false },
  { day: 5, open: '05:30', close: '22:00', closed: false },
  { day: 6, open: '06:00', close: '21:00', closed: false },
  { day: 7, open: '06:00', close: '21:00', closed: false },
]

/* --- 404-only fallback data while /api/reports/*, /api/audit-logs, /api/system-settings are not yet on dev --- */

const FALLBACK_SYSTEM_SETTINGS: SystemSettingItemDto[] = [
  { key: 'auth.otp_expiry_minutes', groupName: 'Tài khoản', value: '5', defaultValue: '5', valueType: 'int', unit: 'phút', description: 'Thời hạn mã OTP', min: 1, max: 30 },
  { key: 'auth.otp_max_attempts', groupName: 'Tài khoản', value: '5', defaultValue: '5', valueType: 'int', unit: 'lần', description: 'Số lần nhập sai OTP tối đa', min: 1, max: 10 },
  { key: 'auth.otp_resend_cooldown_seconds', groupName: 'Tài khoản', value: '60', defaultValue: '60', valueType: 'int', unit: 'giây', description: 'Thời gian chờ gửi lại OTP', min: 30, max: 600 },
  { key: 'auth.login_max_failed_attempts', groupName: 'Tài khoản', value: '5', defaultValue: '5', valueType: 'int', unit: 'lần', description: 'Số lần sai mật khẩu trước khi tạm khóa', min: 3, max: 10 },
  { key: 'auth.login_lockout_minutes', groupName: 'Tài khoản', value: '15', defaultValue: '15', valueType: 'int', unit: 'phút', description: 'Thời gian tạm khóa đăng nhập', min: 1, max: 1440 },
  { key: 'membership.max_remaining_days', groupName: 'Gói', value: '180', defaultValue: '180', valueType: 'int', unit: 'ngày', description: 'Tổng thời hạn gói cộng dồn tối đa khi mua', min: 30, max: 730 },
  { key: 'membership.expiry_reminder_days', groupName: 'Gói', value: '7', defaultValue: '7', valueType: 'int', unit: 'ngày', description: 'Nhắc gói sắp hết hạn trước N ngày', min: 1, max: 30 },
  { key: 'payment.order_expiry_minutes', groupName: 'Thanh toán', value: '15', defaultValue: '15', valueType: 'int', unit: 'phút', description: 'Thời hạn đơn chờ thanh toán', min: 5, max: 60 },
  { key: 'payment.reconcile_interval_minutes', groupName: 'Thanh toán', value: '5', defaultValue: '5', valueType: 'int', unit: 'phút', description: 'Chu kỳ đối soát thanh toán', min: 1, max: 60 },
  { key: 'class.almost_full_threshold_pct', groupName: 'Lớp', value: '20', defaultValue: '20', valueType: 'int', unit: '%', description: 'Ngưỡng nhãn Sắp đầy (còn ≤ N% chỗ)', min: 1, max: 50 },
  { key: 'class.session_reminder_hours', groupName: 'Lớp', value: '2', defaultValue: '2', valueType: 'int', unit: 'giờ', description: 'Nhắc buổi học sắp tới trước N giờ', min: 1, max: 24 },
  { key: 'class.low_enrollment_alert_hours', groupName: 'Lớp', value: '48', defaultValue: '48', valueType: 'int', unit: 'giờ', description: 'Cảnh báo thiếu sĩ số trước buổi đầu N giờ', min: 1, max: 168 },
  { key: 'class.cancel_choice_deadline_days', groupName: 'Lớp', value: '7', defaultValue: '7', valueType: 'int', unit: 'ngày', description: 'Hạn chọn phương án khi trung tâm hủy lớp', min: 1, max: 30 },
  { key: 'policy.cancel_class_min_hours', groupName: 'Giờ quy định', value: '48', defaultValue: '48', valueType: 'int', unit: 'giờ', description: 'Hủy cả lớp tối thiểu trước buổi đầu N giờ', min: 0, max: 168 },
  { key: 'policy.modify_session_min_hours', groupName: 'Giờ quy định', value: '12', defaultValue: '12', valueType: 'int', unit: 'giờ', description: 'Hủy, đổi giờ hoặc đổi phòng một buổi trước N giờ', min: 0, max: 72 },
  { key: 'training.attendance_cutoff_time', groupName: 'Đào tạo', value: '23:59', defaultValue: '23:59', valueType: 'time', unit: 'HH:mm', description: 'Giờ chốt điểm danh và kết quả trong ngày học' },
  { key: 'training.review_window_days', groupName: 'Đào tạo', value: '14', defaultValue: '14', valueType: 'int', unit: 'ngày', description: 'Thời gian mở đánh giá sau khi lớp kết thúc', min: 1, max: 60 },
  { key: 'training.coach_rating_min_reviews', groupName: 'Đào tạo', value: '3', defaultValue: '3', valueType: 'int', unit: 'lượt', description: 'Số lượt đánh giá tối thiểu để hiện điểm HLV', min: 1, max: 20 },
  { key: 'ai.daily_limit_per_coach', groupName: 'AI', value: '20', defaultValue: '20', valueType: 'int', unit: 'lượt/ngày', description: 'Số lần gợi ý AI tối đa mỗi HLV mỗi ngày', min: 1, max: 100 },
  { key: 'center.opening_hours', groupName: 'Trung tâm', value: JSON.stringify(DEFAULT_OPENING_HOURS), defaultValue: JSON.stringify(DEFAULT_OPENING_HOURS), valueType: 'json', unit: null, description: 'Giờ mở cửa theo thứ trong tuần (ISO 8601: 1=Thứ 2 .. 7=Chủ nhật)' },
]

function readLocalSettings(): SystemSettingItemDto[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.SETTINGS)
    if (raw) return JSON.parse(raw) as SystemSettingItemDto[]
  } catch {
    // ignore
  }
  return FALLBACK_SYSTEM_SETTINGS
}

function writeLocalSettings(items: SystemSettingItemDto[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(items))
    const opening = items.find((i) => i.key === 'center.opening_hours')
    if (opening) {
      window.localStorage.setItem(STORAGE_KEYS.OPENING_HOURS, opening.value)
    }
  } catch {
    // ignore
  }
}

function readLocalAuditLogs(): AuditLogItemDto[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS)
    if (raw) return JSON.parse(raw) as AuditLogItemDto[]
  } catch {
    // ignore
  }
  return []
}

function appendLocalAuditLog(entry: Omit<AuditLogItemDto, 'id'>): void {
  try {
    const existing = readLocalAuditLogs()
    const nextId = (existing[0]?.id ?? 1000) + 1
    window.localStorage.setItem(
      STORAGE_KEYS.AUDIT_LOGS,
      JSON.stringify([{ id: nextId, ...entry }, ...existing]),
    )
  } catch {
    // ignore
  }
}

export function readStoredOpeningHoursOverride(): OpeningHourEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.OPENING_HOURS)
    if (raw) {
      const parsed = JSON.parse(raw) as OpeningHourEntry[]
      if (Array.isArray(parsed) && parsed.length === 7) return parsed
    }
  } catch {
    // ignore storage read errors
  }
  return DEFAULT_OPENING_HOURS
}

/**
 * Calls the real Backend API first.
 * Only falls back to localStorage mock on 404 in DEV mode (or explicit VITE_USE_MOCK_API=true)
 * while BE SCMS-54 (/api/audit-logs, /api/system-settings) is not yet merged on dev.
 * Never masks 404/500 errors in production builds.
 */
async function withNotFoundFallback<T>(
  requestFn: () => Promise<T>,
  fallbackFn: () => T,
): Promise<T> {
  try {
    return await requestFn()
  } catch (error) {
    if (
      (import.meta.env.DEV || env.useMockApi) &&
      error instanceof ApiError &&
      error.status === 404
    ) {
      return fallbackFn()
    }
    throw error
  }
}

function normalizeJsonRecord(value: unknown): Record<string, unknown> | null {
  if (!value) return null
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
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
            targetRoute: '/reception/needs-action',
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

/** G16 — GET /api/audit-logs */
export function getAuditLogsApi(
  query: AuditLogsQuery = {},
  signal?: AbortSignal,
): Promise<PagedAuditLogsResponse> {
  return withNotFoundFallback(
    async () => {
      const res = await httpRequest<PagedAuditLogsResponse>('/api/audit-logs', {
        method: 'GET',
        auth: true,
        query: {
          fromDate: query.fromDate,
          toDate: query.toDate,
          actorId: query.actorId,
          action: query.action,
          entityType: query.entityType,
          entityId: query.entityId,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 50,
        },
        signal,
      })
      return {
        ...res,
        items: res.items.map((item) => ({
          ...item,
          oldValues: normalizeJsonRecord(item.oldValues),
          newValues: normalizeJsonRecord(item.newValues),
        })),
      }
    },
    () => {
      const items = readLocalAuditLogs()
      return {
        items,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 50,
        totalCount: items.length,
      }
    },
  )
}

/** G17 — GET /api/system-settings */
export function getSystemSettingsApi(signal?: AbortSignal): Promise<SystemSettingItemDto[]> {
  return withNotFoundFallback(
    () =>
      httpRequest<SystemSettingItemDto[]>('/api/system-settings', {
        method: 'GET',
        auth: true,
        signal,
      }),
    () => readLocalSettings(),
  )
}

/** G17 — PUT /api/system-settings */
export function updateSystemSettingsApi(
  payload: UpdateSystemSettingsRequest,
  signal?: AbortSignal,
): Promise<SystemSettingItemDto[]> {
  return withNotFoundFallback(
    () =>
      httpRequest<SystemSettingItemDto[]>('/api/system-settings', {
        method: 'PUT',
        auth: true,
        body: payload,
        signal,
      }),
    () => {
      const existing = readLocalSettings()
      const nowIso = new Date().toISOString()
      const oldDiff: Record<string, string> = {}
      const newDiff: Record<string, string> = {}
      const updated = existing.map((setting) => {
        const match = payload.items.find((i) => i.key === setting.key)
        if (!match || match.value === setting.value) return setting
        oldDiff[setting.key] = setting.value
        newDiff[setting.key] = match.value
        return { ...setting, value: match.value, updatedAt: nowIso }
      })
      writeLocalSettings(updated)
      const changedKeys = Object.keys(newDiff)
      if (changedKeys.length > 0) {
        appendLocalAuditLog({
          occurredAt: nowIso,
          actorId: 1,
          actorName: 'Quản lý',
          actorRole: 'MANAGER',
          actionGroup: 'Phân quyền & Cấu hình',
          action: 'SYSTEM_SETTING_UPDATED',
          entityType: 'SystemSetting',
          entityId: changedKeys.join(', '),
          summary: `Cập nhật ${changedKeys.length} cấu hình hệ thống (${changedKeys.join(', ')})`,
          oldValues: oldDiff,
          newValues: newDiff,
        })
      }
      return updated
    },
  )
}
