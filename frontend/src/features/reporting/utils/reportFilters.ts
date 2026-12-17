import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'
import { firstDayOfMonthIsoVn, todayIsoVn } from '@/utils/date'
import type {
  AttendanceReportDto,
  ClassesReportDto,
  MembersReportDto,
  ReportExportQuery,
  ReportTabType,
  RevenueGroupBy,
  RevenueReportDto,
} from '../types/manager.types'

/**
 * Permission codes that unlock report groups (docs/db seed, UC39):
 *  - report.class   -> classes + attendance (Receptionist: every class; Coach: own classes only)
 *  - report.revenue -> revenue (controller restricts the role to Manager and Receptionist)
 * The members report and the dashboard are Manager-only on the server.
 */
export const REPORT_PERMISSION = {
  Class: 'report.class',
  Revenue: 'report.revenue',
} as const

export const ALL_REPORT_TABS: readonly ReportTabType[] = ['members', 'classes', 'revenue', 'attendance']

/** Mirrors ReportsController authorization + ReportService permission checks. */
export function visibleReportTabs(
  role: UserRole,
  hasPermission: (code: string) => boolean,
): ReportTabType[] {
  if (role === USER_ROLE.Manager) return [...ALL_REPORT_TABS]
  const tabs: ReportTabType[] = []
  const canClass =
    (role === USER_ROLE.Receptionist || role === USER_ROLE.Coach) &&
    hasPermission(REPORT_PERMISSION.Class)
  const canRevenue = role === USER_ROLE.Receptionist && hasPermission(REPORT_PERMISSION.Revenue)
  if (canClass) tabs.push('classes')
  if (canRevenue) tabs.push('revenue')
  if (canClass) tabs.push('attendance')
  return tabs
}

/** A Coach is always scoped to their own classes by the server; the coach filter is meaningless. */
export function canFilterByCoach(role: UserRole): boolean {
  return role !== USER_ROLE.Coach
}

export interface ReportFilters {
  fromDate: string
  toDate: string
  membershipStatus: string
  classStatus: string
  sportId: string
  courseId: string
  coachId: string
  classId: string
  orderType: string
  method: string
  collectorId: string
  groupBy: RevenueGroupBy
}

export function defaultReportFilters(): ReportFilters {
  return {
    fromDate: firstDayOfMonthIsoVn(),
    toDate: todayIsoVn(),
    membershipStatus: '',
    classStatus: '',
    sportId: '',
    courseId: '',
    coachId: '',
    classId: '',
    orderType: '',
    method: '',
    collectorId: '',
    groupBy: 'day',
  }
}

export const MEMBERSHIP_STATUS_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'ACTIVE', label: 'Đang hoạt động' },
  { value: 'PENDING_START', label: 'Chờ bắt đầu' },
  { value: 'EXPIRED', label: 'Hết hạn' },
] as const

/** ClassStatuses on the backend; the class report accepts any of them. */
export const CLASS_STATUS_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'DRAFT', label: 'Nháp' },
  { value: 'OPEN', label: 'Mở đăng ký' },
  { value: 'ONGOING', label: 'Đang diễn ra' },
  { value: 'FINISHED', label: 'Đã kết thúc' },
  { value: 'CANCELLED', label: 'Đã hủy' },
] as const

/** ReportService accepts only these two order types ("CLASS" also covers class-change differences). */
export const REVENUE_ORDER_TYPE_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'MEMBERSHIP', label: 'Gói thành viên' },
  { value: 'CLASS', label: 'Đăng ký lớp' },
] as const

export const REVENUE_METHOD_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'VIETQR', label: 'Chuyển khoản VietQR' },
] as const

export function validateDateRange(fromDate: string, toDate: string): string | null {
  if (!fromDate || !toDate) return 'Vui lòng chọn đầy đủ khoảng thời gian.'
  if (fromDate > toDate) return 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.'
  const diffMs = Date.parse(toDate) - Date.parse(fromDate)
  const diffDays = Math.round(diffMs / 86_400_000)
  if (diffDays > 366) return 'Khoảng thời gian báo cáo tối đa 366 ngày.'
  return null
}

function toId(value: string): number | undefined {
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

/**
 * The exact query the backend supports for one report. The same object feeds the data request and
 * the export request, so a file always represents the selection on screen. Filters that a report
 * does not support (or that the role may not use) are never sent.
 */
export function buildReportQuery(
  tab: ReportTabType,
  filters: ReportFilters,
  role: UserRole,
): Partial<ReportExportQuery> & { fromDate: string; toDate: string } {
  const range = { fromDate: filters.fromDate, toDate: filters.toDate }
  const coachId = canFilterByCoach(role) ? toId(filters.coachId) : undefined
  switch (tab) {
    case 'members':
      return { ...range, status: filters.membershipStatus || undefined }
    case 'classes':
      return {
        ...range,
        sportId: toId(filters.sportId),
        courseId: toId(filters.courseId),
        coachId,
        status: filters.classStatus || undefined,
      }
    case 'revenue':
      return {
        ...range,
        groupBy: filters.groupBy,
        orderType: filters.orderType || undefined,
        method: filters.method || undefined,
        collectedBy: filters.method === 'VIETQR' ? undefined : toId(filters.collectorId),
      }
    case 'attendance':
      return {
        ...range,
        sportId: toId(filters.sportId),
        courseId: toId(filters.courseId),
        coachId,
        classId: toId(filters.classId),
      }
  }
}

/** Stable text key of a query, used to detect "same selection" and to drive effects. */
export function reportQueryKey(tab: ReportTabType, query: object): string {
  return JSON.stringify([tab, Object.entries(query).filter(([, v]) => v !== undefined).sort()])
}

/* ---------------- lookup catalog and dependent filters ---------------- */

export interface CatalogSport {
  id: number
  name: string
}
export interface CatalogCourse {
  id: number
  sportId: number
  name: string
}
export interface CatalogClass {
  id: number
  sportId: number
  courseId: number
  coachId: number
  name: string
  coachName: string
}
export interface CatalogCollector {
  id: number
  name: string
}
export interface ReportCatalog {
  sports: CatalogSport[]
  courses: CatalogCourse[]
  classes: CatalogClass[]
  collectors: CatalogCollector[]
}

export const EMPTY_CATALOG: ReportCatalog = { sports: [], courses: [], classes: [], collectors: [] }

export interface SelectChoice {
  value: string
  label: string
}

const ALL: SelectChoice = { value: '', label: 'Tất cả' }

export function sportChoices(catalog: ReportCatalog): SelectChoice[] {
  return [ALL, ...catalog.sports.map((s) => ({ value: String(s.id), label: s.name }))]
}

export function courseChoices(catalog: ReportCatalog, filters: ReportFilters): SelectChoice[] {
  const sportId = toId(filters.sportId)
  return [
    ALL,
    ...catalog.courses
      .filter((c) => sportId === undefined || c.sportId === sportId)
      .map((c) => ({ value: String(c.id), label: c.name })),
  ]
}

function classesFor(catalog: ReportCatalog, filters: ReportFilters, withCoach: boolean): CatalogClass[] {
  const sportId = toId(filters.sportId)
  const courseId = toId(filters.courseId)
  const coachId = withCoach ? toId(filters.coachId) : undefined
  return catalog.classes.filter(
    (c) =>
      (sportId === undefined || c.sportId === sportId) &&
      (courseId === undefined || c.courseId === courseId) &&
      (coachId === undefined || c.coachId === coachId),
  )
}

/** Coaches that have at least one class under the chosen sport/course. */
export function coachChoices(catalog: ReportCatalog, filters: ReportFilters): SelectChoice[] {
  const seen = new Map<number, string>()
  for (const c of classesFor(catalog, filters, false)) seen.set(c.coachId, c.coachName)
  return [
    ALL,
    ...[...seen.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
      .map(([id, name]) => ({ value: String(id), label: name })),
  ]
}

export function classChoices(catalog: ReportCatalog, filters: ReportFilters): SelectChoice[] {
  return [ALL, ...classesFor(catalog, filters, true).map((c) => ({ value: String(c.id), label: c.name }))]
}

export function collectorChoices(catalog: ReportCatalog): SelectChoice[] {
  return [ALL, ...catalog.collectors.map((c) => ({ value: String(c.id), label: c.name }))]
}

/** Labels of the filters that reconcileFilters had to clear, for the user notice. */
export const FILTER_LABEL = {
  courseId: 'Khóa học',
  coachId: 'Huấn luyện viên',
  classId: 'Lớp',
  collectorId: 'Người thu',
} as const

export interface ReconcileResult {
  filters: ReportFilters
  cleared: string[]
}

/**
 * Clears every selection that is no longer valid for the current parents, or no longer exists in
 * the authorized lookup data. `loaded` flags tell which lookups are ready: a selection is never
 * cleared against a lookup that has not loaded (it would be wiped by an empty list).
 */
export function reconcileFilters(
  filters: ReportFilters,
  catalog: ReportCatalog,
  loaded: { catalog: boolean; collectors: boolean },
): ReconcileResult {
  const next = { ...filters }
  const cleared: string[] = []
  const drop = (key: 'courseId' | 'coachId' | 'classId' | 'collectorId') => {
    next[key] = ''
    cleared.push(FILTER_LABEL[key])
  }
  const has = (choices: SelectChoice[], value: string) => choices.some((c) => c.value === value)

  if (loaded.catalog) {
    if (next.sportId && !has(sportChoices(catalog), next.sportId)) next.sportId = ''
    if (next.courseId && !has(courseChoices(catalog, next), next.courseId)) drop('courseId')
    if (next.coachId && !has(coachChoices(catalog, next), next.coachId)) drop('coachId')
    if (next.classId && !has(classChoices(catalog, next), next.classId)) drop('classId')
  }
  if (loaded.collectors && next.collectorId && !has(collectorChoices(catalog), next.collectorId)) {
    drop('collectorId')
  }
  return { filters: next, cleared }
}

/* ---------------- export availability ---------------- */

/**
 * True when the backend export would produce a file (ReportService.ExportAsync throws
 * "Không có dữ liệu" otherwise). Members are judged on every aggregate, not on the daily rows:
 * a report with only aggregate numbers is still exportable.
 */
export function reportHasExportData(
  tab: ReportTabType,
  reports: {
    members: MembersReportDto | null
    classes: ClassesReportDto | null
    revenue: RevenueReportDto | null
    attendance: AttendanceReportDto | null
  },
): boolean {
  switch (tab) {
    case 'members': {
      const r = reports.members
      return !!r && (r.totalNewMembers > 0 || r.totalCheckIns > 0 || r.activeMemberships > 0 ||
        r.expiringMemberships.length > 0)
    }
    case 'classes':
      return (reports.classes?.classes.length ?? 0) > 0
    case 'revenue':
      return (reports.revenue?.series.length ?? 0) > 0
    case 'attendance':
      return (reports.attendance?.byClass.length ?? 0) > 0
  }
}
