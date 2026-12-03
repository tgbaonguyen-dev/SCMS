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
  CashSummaryDto,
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
  { key: 'auth.otp_expiry_minutes', groupName: 'Tài khoản', value: '5', defaultValue: '5', valueType: 'int', unit: 'phút', description: 'Thời hạn mã OTP (FR-1.3)', min: 1, max: 30 },
  { key: 'auth.otp_max_attempts', groupName: 'Tài khoản', value: '5', defaultValue: '5', valueType: 'int', unit: 'lần', description: 'Số lần nhập sai OTP tối đa', min: 1, max: 10 },
  { key: 'auth.otp_resend_cooldown_seconds', groupName: 'Tài khoản', value: '60', defaultValue: '60', valueType: 'int', unit: 'giây', description: 'Thời gian chờ gửi lại OTP', min: 30, max: 600 },
  { key: 'auth.login_max_failed_attempts', groupName: 'Tài khoản', value: '5', defaultValue: '5', valueType: 'int', unit: 'lần', description: 'Số lần sai mật khẩu trước khi tạm khóa', min: 3, max: 10 },
  { key: 'auth.login_lockout_minutes', groupName: 'Tài khoản', value: '15', defaultValue: '15', valueType: 'int', unit: 'phút', description: 'Thời gian tạm khóa đăng nhập', min: 1, max: 1440 },
  { key: 'membership.max_remaining_days', groupName: 'Gói', value: '180', defaultValue: '180', valueType: 'int', unit: 'ngày', description: 'Trần tổng thời hạn gói còn lại khi mua (BR-10)', min: 30, max: 730 },
  { key: 'membership.expiry_reminder_days', groupName: 'Gói', value: '7', defaultValue: '7', valueType: 'int', unit: 'ngày', description: 'Nhắc gói sắp hết hạn trước N ngày (FR-1.13)', min: 1, max: 30 },
  { key: 'payment.order_expiry_minutes', groupName: 'Thanh toán', value: '15', defaultValue: '15', valueType: 'int', unit: 'phút', description: 'Thời hạn đơn chờ thanh toán (BR-4)', min: 5, max: 60 },
  { key: 'payment.reconcile_interval_minutes', groupName: 'Thanh toán', value: '5', defaultValue: '5', valueType: 'int', unit: 'phút', description: 'Chu kỳ đối soát thanh toán (FR-3.5)', min: 1, max: 60 },
  { key: 'class.almost_full_threshold_pct', groupName: 'Lớp', value: '20', defaultValue: '20', valueType: 'int', unit: '%', description: 'Ngưỡng nhãn Sắp đầy (còn ≤ N% chỗ, FR-2.10)', min: 1, max: 50 },
  { key: 'class.session_reminder_hours', groupName: 'Lớp', value: '2', defaultValue: '2', valueType: 'int', unit: 'giờ', description: 'Nhắc buổi học sắp tới trước N giờ (FR-2.17)', min: 1, max: 24 },
  { key: 'class.low_enrollment_alert_hours', groupName: 'Lớp', value: '48', defaultValue: '48', valueType: 'int', unit: 'giờ', description: 'Cảnh báo thiếu sĩ số trước buổi đầu N giờ (FR-2.22)', min: 1, max: 168 },
  { key: 'class.cancel_choice_deadline_days', groupName: 'Lớp', value: '7', defaultValue: '7', valueType: 'int', unit: 'ngày', description: 'Hạn chọn phương án khi trung tâm hủy lớp (BR-6)', min: 1, max: 30 },
  { key: 'policy.cancel_class_min_hours', groupName: 'Giờ quy định', value: '48', defaultValue: '48', valueType: 'int', unit: 'giờ', description: 'Hủy cả lớp tối thiểu trước buổi đầu N giờ', min: 0, max: 168 },
  { key: 'policy.modify_session_min_hours', groupName: 'Giờ quy định', value: '12', defaultValue: '12', valueType: 'int', unit: 'giờ', description: 'Hủy, đổi giờ hoặc đổi phòng một buổi trước N giờ', min: 0, max: 72 },
  { key: 'training.attendance_cutoff_time', groupName: 'Đào tạo', value: '23:59', defaultValue: '23:59', valueType: 'time', unit: 'HH:mm', description: 'Giờ chốt điểm danh và kết quả trong ngày học (BR-12)' },
  { key: 'training.review_window_days', groupName: 'Đào tạo', value: '14', defaultValue: '14', valueType: 'int', unit: 'ngày', description: 'Thời gian mở đánh giá sau khi lớp kết thúc (FR-4.12)', min: 1, max: 60 },
  { key: 'training.coach_rating_min_reviews', groupName: 'Đào tạo', value: '3', defaultValue: '3', valueType: 'int', unit: 'lượt', description: 'Số lượt đánh giá tối thiểu để hiện điểm HLV (FR-1.19)', min: 1, max: 20 },
  { key: 'ai.daily_limit_per_coach', groupName: 'AI', value: '20', defaultValue: '20', valueType: 'int', unit: 'lượt/ngày', description: 'Số lần gợi ý AI tối đa mỗi HLV mỗi ngày (FR-5.6)', min: 1, max: 100 },
  { key: 'center.opening_hours', groupName: 'Trung tâm', value: JSON.stringify(DEFAULT_OPENING_HOURS), defaultValue: JSON.stringify(DEFAULT_OPENING_HOURS), valueType: 'json', unit: null, description: 'Giờ mở cửa theo thứ trong tuần (ISO 8601: 1=Thứ 2 .. 7=Chủ nhật)' },
]

const FALLBACK_DASHBOARD: ManagerDashboardDto = {
  newMembersThisMonth: 0,
  activeMemberships: 0,
  expiringMemberships7Days: 0,
  todayCheckIns: 0,
  openOrRunningClasses: 0,
  avgClassFillRatePct: 0,
  todayRevenueVnd: 0,
  monthRevenueVnd: 0,
  anomalyOrdersCount: 0,
  avgAttendanceRate30DaysPct: 0,
  pendingActions: [],
  lowEnrollmentAlerts: [],
}

const FALLBACK_MEMBERS_REPORT: MembersReportDto = {
  totalNewMembers: 0,
  activeMemberships: 0,
  expiringSoonCount: 0,
  totalCheckIns: 0,
  dailyTrend: [],
  expiringMemberships: [],
}

const FALLBACK_CLASSES_REPORT: ClassesReportDto = {
  totalClasses: 0,
  avgFillRatePct: 0,
  lowEnrollmentCount: 0,
  missingResultSessionsCount: 0,
  classes: [],
  missingResultSessions: [],
}

const FALLBACK_REVENUE_REPORT: RevenueReportDto = {
  grossRevenueVnd: 0,
  totalRefundedVnd: 0,
  netRevenueVnd: 0,
  membershipRevenueVnd: 0,
  classRevenueVnd: 0,
  vietQrRevenueVnd: 0,
  cashRevenueVnd: 0,
  series: [],
  cashByCollector: [],
}

const FALLBACK_ATTENDANCE_REPORT: AttendanceReportDto = {
  overallAttendanceRatePct: 0,
  totalPresent: 0,
  totalLate: 0,
  totalAbsent: 0,
  byClass: [],
}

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
 * Calls the real Backend API first. Only falls back gracefully when the backend endpoint
 * returns 404 (controller not yet merged on dev) so Manager screens never break on /manager.
 */
async function withNotFoundFallback<T>(
  requestFn: () => Promise<T>,
  fallbackFn: () => T,
): Promise<T> {
  try {
    return await requestFn()
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return fallbackFn()
    }
    throw error
  }
}

/* --- 10 Real Backend REST API Functions --- */

/** G01 — GET /api/reports/dashboard */
export function getManagerDashboardApi(
  query?: Partial<ReportDateRangeQuery>,
  signal?: AbortSignal,
): Promise<ManagerDashboardDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<ManagerDashboardDto>('/api/reports/dashboard', {
        method: 'GET',
        auth: true,
        query: { fromDate: query?.fromDate, toDate: query?.toDate },
        signal,
      }),
    () => FALLBACK_DASHBOARD,
  )
}

/** UC39 Alt 1 — GET /api/reports/cash-summary/me */
export function getMyCashSummaryApi(
  date?: string,
  signal?: AbortSignal,
): Promise<CashSummaryDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<CashSummaryDto>('/api/reports/cash-summary/me', {
        method: 'GET',
        auth: true,
        query: { date },
        signal,
      }),
    () => ({
      date: date ?? new Date().toISOString().slice(0, 10),
      collectorName: '',
      totalCashVnd: 0,
      transactionCount: 0,
      transactions: [],
    }),
  )
}

/** G15 Tab 1 — GET /api/reports/members */
export function getMembersReportApi(
  query: ReportDateRangeQuery & { status?: string },
  signal?: AbortSignal,
): Promise<MembersReportDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<MembersReportDto>('/api/reports/members', {
        method: 'GET',
        auth: true,
        query: { fromDate: query.fromDate, toDate: query.toDate, status: query.status },
        signal,
      }),
    () => FALLBACK_MEMBERS_REPORT,
  )
}

/** G15 Tab 2 — GET /api/reports/classes */
export function getClassesReportApi(
  query: ReportDateRangeQuery & { sportId?: string; status?: string },
  signal?: AbortSignal,
): Promise<ClassesReportDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<ClassesReportDto>('/api/reports/classes', {
        method: 'GET',
        auth: true,
        query: {
          fromDate: query.fromDate,
          toDate: query.toDate,
          sportId: query.sportId,
          status: query.status,
        },
        signal,
      }),
    () => FALLBACK_CLASSES_REPORT,
  )
}

/** G15 Tab 3 — GET /api/reports/revenue */
export function getRevenueReportApi(
  query: ReportDateRangeQuery & { groupBy?: RevenueGroupBy },
  signal?: AbortSignal,
): Promise<RevenueReportDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<RevenueReportDto>('/api/reports/revenue', {
        method: 'GET',
        auth: true,
        query: {
          fromDate: query.fromDate,
          toDate: query.toDate,
          groupBy: query.groupBy ?? 'day',
        },
        signal,
      }),
    () => FALLBACK_REVENUE_REPORT,
  )
}

/** G15 Tab 4 — GET /api/reports/attendance */
export function getAttendanceReportApi(
  query: ReportDateRangeQuery & { classId?: string },
  signal?: AbortSignal,
): Promise<AttendanceReportDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<AttendanceReportDto>('/api/reports/attendance', {
        method: 'GET',
        auth: true,
        query: {
          fromDate: query.fromDate,
          toDate: query.toDate,
          classId: query.classId,
        },
        signal,
      }),
    () => FALLBACK_ATTENDANCE_REPORT,
  )
}

/** G15 Export — GET /api/reports/{reportType}/export?format=xlsx|pdf&fromDate=&toDate= */
export function exportReportFileApi(
  reportType: ReportTabType,
  format: ReportExportFormat,
  query: ReportDateRangeQuery,
  signal?: AbortSignal,
): Promise<BlobDownloadResult> {
  return httpDownloadBlob(`/api/reports/${encodeURIComponent(reportType)}/export`, {
    method: 'GET',
    auth: true,
    query: {
      format,
      fromDate: query.fromDate,
      toDate: query.toDate,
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
    () =>
      httpRequest<PagedAuditLogsResponse>('/api/audit-logs', {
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
      }),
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
