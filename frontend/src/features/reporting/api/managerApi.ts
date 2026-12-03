import {
  httpDownloadBlob,
  httpRequest,
  type BlobDownloadResult,
} from '@/lib/http/httpClient'
import type {
  AttendanceReportDto,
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

const OPENING_HOURS_STORAGE_KEY = 'scms_opening_hours_v1'

export const DEFAULT_OPENING_HOURS: OpeningHourEntry[] = [
  { day: 1, open: '05:30', close: '22:00', closed: false },
  { day: 2, open: '05:30', close: '22:00', closed: false },
  { day: 3, open: '05:30', close: '22:00', closed: false },
  { day: 4, open: '05:30', close: '22:00', closed: false },
  { day: 5, open: '05:30', close: '22:00', closed: false },
  { day: 6, open: '06:00', close: '21:00', closed: false },
  { day: 7, open: '06:00', close: '21:00', closed: false },
]

export function readStoredOpeningHoursOverride(): OpeningHourEntry[] {
  try {
    const raw = window.localStorage.getItem(OPENING_HOURS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as OpeningHourEntry[]
      if (Array.isArray(parsed) && parsed.length === 7) return parsed
    }
  } catch {
    // ignore storage read errors
  }
  return DEFAULT_OPENING_HOURS
}

/* --- 10 Real Backend REST API Functions (No Mock Fallback) --- */

/** G01 — GET /api/reports/dashboard */
export function getManagerDashboardApi(
  query?: Partial<ReportDateRangeQuery>,
  signal?: AbortSignal,
): Promise<ManagerDashboardDto> {
  return httpRequest<ManagerDashboardDto>('/api/reports/dashboard', {
    method: 'GET',
    auth: true,
    query: { fromDate: query?.fromDate, toDate: query?.toDate },
    signal,
  })
}

/** UC39 Alt 1 — GET /api/reports/cash-summary/me */
export function getMyCashSummaryApi(
  date?: string,
  signal?: AbortSignal,
): Promise<CashSummaryDto> {
  return httpRequest<CashSummaryDto>('/api/reports/cash-summary/me', {
    method: 'GET',
    auth: true,
    query: { date },
    signal,
  })
}

/** G15 Tab 1 — GET /api/reports/members */
export function getMembersReportApi(
  query: ReportDateRangeQuery & { status?: string },
  signal?: AbortSignal,
): Promise<MembersReportDto> {
  return httpRequest<MembersReportDto>('/api/reports/members', {
    method: 'GET',
    auth: true,
    query: { fromDate: query.fromDate, toDate: query.toDate, status: query.status },
    signal,
  })
}

/** G15 Tab 2 — GET /api/reports/classes */
export function getClassesReportApi(
  query: ReportDateRangeQuery & { sportId?: string; status?: string },
  signal?: AbortSignal,
): Promise<ClassesReportDto> {
  return httpRequest<ClassesReportDto>('/api/reports/classes', {
    method: 'GET',
    auth: true,
    query: {
      fromDate: query.fromDate,
      toDate: query.toDate,
      sportId: query.sportId,
      status: query.status,
    },
    signal,
  })
}

/** G15 Tab 3 — GET /api/reports/revenue */
export function getRevenueReportApi(
  query: ReportDateRangeQuery & { groupBy?: RevenueGroupBy },
  signal?: AbortSignal,
): Promise<RevenueReportDto> {
  return httpRequest<RevenueReportDto>('/api/reports/revenue', {
    method: 'GET',
    auth: true,
    query: {
      fromDate: query.fromDate,
      toDate: query.toDate,
      groupBy: query.groupBy ?? 'day',
    },
    signal,
  })
}

/** G15 Tab 4 — GET /api/reports/attendance */
export function getAttendanceReportApi(
  query: ReportDateRangeQuery & { classId?: string },
  signal?: AbortSignal,
): Promise<AttendanceReportDto> {
  return httpRequest<AttendanceReportDto>('/api/reports/attendance', {
    method: 'GET',
    auth: true,
    query: {
      fromDate: query.fromDate,
      toDate: query.toDate,
      classId: query.classId,
    },
    signal,
  })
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
  return httpRequest<PagedAuditLogsResponse>('/api/audit-logs', {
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
}

/** G17 — GET /api/system-settings */
export function getSystemSettingsApi(signal?: AbortSignal): Promise<SystemSettingItemDto[]> {
  return httpRequest<SystemSettingItemDto[]>('/api/system-settings', {
    method: 'GET',
    auth: true,
    signal,
  })
}

/** G17 — PUT /api/system-settings */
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
