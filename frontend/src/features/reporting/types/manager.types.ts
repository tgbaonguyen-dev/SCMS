import type { PagedResult, PaginationQuery } from '@/types/api.types'

/* --- G01: Manager Dashboard (GET /api/reports/dashboard) --- */

export interface LowEnrollmentAlertItem {
  classId: number
  className: string
  sportName: string
  coachName: string
  enrolledCount: number
  minStudents: number
  maxStudents: number
  startDate: string
  hoursUntilStart: number
}

export interface ManagerPendingActionItem {
  id: string
  type: 'PAYMENT_EXCEPTION' | 'LOW_ENROLLMENT' | 'SUPPORT_TICKET' | 'MISSING_RESULT'
  title: string
  count: number
  severity: 'danger' | 'warning' | 'info'
  targetRoute: string
}

export interface ManagerDashboardDto {
  newMembersThisMonth: number
  activeMemberships: number
  expiringMemberships7Days: number
  todayCheckIns: number
  openOrRunningClasses: number
  avgClassFillRatePct: number
  todayRevenueVnd: number
  monthRevenueVnd: number
  anomalyOrdersCount: number
  avgAttendanceRate30DaysPct: number
  pendingActions: ManagerPendingActionItem[]
  lowEnrollmentAlerts: LowEnrollmentAlertItem[]
}

/* --- Receptionist Cash Summary (GET /api/reports/cash-summary/me) --- */

export interface CashSummaryTransactionDto {
  orderId: number
  orderCode: string
  memberName: string
  itemDescription: string
  amountVnd: number
  paidAt: string
}

export interface CashSummaryDto {
  date: string
  collectorName: string
  totalCashVnd: number
  transactionCount: number
  transactions: CashSummaryTransactionDto[]
}

/* --- G15: 4-Tab Reports (UC39) --- */

export type ReportTabType = 'members' | 'classes' | 'revenue' | 'attendance'
export type ReportExportFormat = 'xlsx' | 'pdf'
export type RevenueGroupBy = 'day' | 'month'

export interface ReportDateRangeQuery {
  fromDate: string
  toDate: string
}

export interface MembersReportDto {
  totalNewMembers: number
  activeMemberships: number
  expiringSoonCount: number
  totalCheckIns: number
  dailyTrend: Array<{ date: string; newMembers: number; checkIns: number }>
  expiringMemberships: Array<{
    memberCode: string
    memberName: string
    planName: string
    endDate: string
    daysLeft: number
  }>
}

export interface ClassesReportDto {
  totalClasses: number
  avgFillRatePct: number
  lowEnrollmentCount: number
  missingResultSessionsCount: number
  classes: Array<{
    classId: number
    className: string
    sportName: string
    coachName: string
    status: string
    enrolledCount: number
    isLowEnrollment: boolean
    maxStudents: number
    fillRatePct: number
    avgClassRating: number | null
    avgCoachRating: number | null
  }>
  missingResultSessions: Array<{
    sessionId: number
    className: string
    seqNo: number
    sessionDate: string
    coachName: string
  }>
}

export interface RevenueReportDto {
  grossRevenueVnd: number
  totalRefundedVnd: number
  netRevenueVnd: number
  membershipRevenueVnd: number
  classRevenueVnd: number
  vietQrRevenueVnd: number
  cashRevenueVnd: number
  series: Array<{
    label: string
    grossVnd: number
    refundedVnd: number
    netVnd: number
  }>
  cashByCollector: Array<{
    date: string
    collectorName: string
    transactionCount?: number
    cashAmountVnd: number
  }>
  byMembershipPlan: Array<{
    planName: string
    orderCount: number
    renewalCount: number
    amountVnd: number
  }>
  bySport: Array<{
    sportName: string
    orderCount: number
    amountVnd: number
  }>
}

export interface AttendanceReportDto {
  overallAttendanceRatePct: number
  totalPresent: number
  totalLate: number
  totalAbsent: number
  byClass: Array<{
    classId: number
    className: string
    sportName: string
    coachName: string
    presentCount: number
    lateCount: number
    absentCount: number
    attendanceRatePct: number
  }>
}

/* --- G16: Audit Logs (UC40 — GET /api/audit-logs) --- */

export interface AuditLogItemDto {
  id: number
  occurredAt: string
  actorId: number | null
  actorName: string
  actorRole: string
  actionGroup: string
  action: string
  entityType: string
  entityId: string | null
  entityCode?: string | null
  summary: string
  reason?: string | null
  isEmergency?: boolean
  oldValues?: Record<string, unknown> | null
  newValues?: Record<string, unknown> | null
}

export interface AuditLogsQuery extends PaginationQuery {
  actionGroup?: string
  sort?: 'asc' | 'desc'
  fromDate?: string
  toDate?: string
  actorId?: string
  action?: string
  entityType?: string
  entityId?: string
}

export type PagedAuditLogsResponse = PagedResult<AuditLogItemDto>

/* --- G17: System Settings (UC41 — GET/PUT /api/system-settings) --- */

export interface OpeningHourEntry {
  day: number // ISO 8601: 1 = Monday .. 7 = Sunday
  open: string // HH:mm
  close: string // HH:mm
  closed: boolean
}

export interface SystemSettingItemDto {
  key: string
  groupName: string
  value: string
  defaultValue: string
  valueType: 'int' | 'time' | 'json' | 'string' | 'bool'
  unit?: string | null
  description: string
  min?: number
  max?: number
  updatedByName?: string | null
  updatedAt?: string | null
  /** Optimistic concurrency token (PostgreSQL xmin) returned by BE SCMS-54. */
  rowVersion?: string | number | null
}

export interface UpdateSystemSettingsRequest {
  items: Array<{ key: string; value: string; rowVersion?: string | number | null }>
}
