import { useEffect, useMemo, useState } from 'react'
import { reportAccessDenied } from '@/config/portalAccess'
import {
  getAttendanceReportApi,
  getClassesReportApi,
  getMembersReportApi,
  getRevenueReportApi,
} from '../api/managerApi'
import type {
  AttendanceReportDto,
  ClassesReportDto,
  MembersReportDto,
  ReportExportQuery,
  ReportTabType,
  RevenueReportDto,
} from '../types/manager.types'
import { reportQueryKey } from '../utils/reportFilters'

export interface LoadedReports {
  members: MembersReportDto | null
  classes: ClassesReportDto | null
  revenue: RevenueReportDto | null
  attendance: AttendanceReportDto | null
}

const NO_REPORTS: LoadedReports = { members: null, classes: null, revenue: null, attendance: null }

export type ReportLoadStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface UseReportDataResult {
  reports: LoadedReports
  status: ReportLoadStatus
  errorMessage: string | null
  /** Query key of the data on screen; equals the current key only when the display is up to date. */
  loadedKey: string | null
}

type TabQuery = Partial<ReportExportQuery> & { fromDate: string; toDate: string }

interface Settled {
  key: string
  reload: number
  reports: LoadedReports
  error: string | null
}

/**
 * Loads one report for the given query. Every change of tab, query or reload counter aborts the
 * previous request, and an answer is only used when it belongs to the current selection, so an
 * obsolete response can never overwrite newer filter results. Status, data and the error are all
 * derived from the settled request, never copied between renders.
 */
export function useReportData(
  tab: ReportTabType,
  query: TabQuery,
  enabled: boolean,
  reloadCounter: number,
): UseReportDataResult {
  const [settled, setSettled] = useState<Settled | null>(null)
  const key = reportQueryKey(tab, query)
  // The query object is fully described by `key`; keep one stable copy per key for the effect.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const stableQuery = useMemo(() => query, [key])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    const request = (): Promise<Partial<LoadedReports>> => {
      switch (tab) {
        case 'members':
          return getMembersReportApi(stableQuery, signal).then((members) => ({ members }))
        case 'classes':
          return getClassesReportApi(stableQuery, signal).then((classes) => ({ classes }))
        case 'revenue':
          return getRevenueReportApi(stableQuery, signal).then((revenue) => ({ revenue }))
        case 'attendance':
          return getAttendanceReportApi(stableQuery, signal).then((attendance) => ({ attendance }))
      }
    }
    request()
      .then((loaded) => {
        if (signal.aborted) return
        setSettled({ key, reload: reloadCounter, reports: { ...NO_REPORTS, ...loaded }, error: null })
      })
      .catch((error: unknown) => {
        if (signal.aborted) return
        // A revoked permission becomes the shared 403 page instead of a retryable error.
        if (reportAccessDenied(error)) return
        setSettled({
          key,
          reload: reloadCounter,
          reports: NO_REPORTS,
          error: error instanceof Error ? error.message : 'Không thể tải báo cáo lúc này.',
        })
      })
    return () => controller.abort()
  }, [tab, key, stableQuery, enabled, reloadCounter])

  if (!enabled) return { reports: NO_REPORTS, status: 'idle', errorMessage: null, loadedKey: null }
  if (!settled || settled.key !== key || settled.reload !== reloadCounter) {
    return { reports: NO_REPORTS, status: 'loading', errorMessage: null, loadedKey: null }
  }
  return {
    reports: settled.reports,
    status: settled.error ? 'error' : 'ready',
    errorMessage: settled.error,
    loadedKey: settled.error ? null : settled.key,
  }
}
