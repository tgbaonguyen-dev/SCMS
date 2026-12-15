import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  loadReportClasses,
  loadReportCollectors,
  loadReportCourses,
  loadReportSports,
} from '../api/reportLookupApi'
import {
  EMPTY_CATALOG,
  validateDateRange,
  type CatalogClass,
  type CatalogCollector,
  type CatalogCourse,
  type CatalogSport,
  type ReportCatalog,
} from '../utils/reportFilters'

export type LookupStatus = 'idle' | 'loading' | 'ready' | 'error'

interface UseReportCatalogOptions {
  /** Sports, courses and classes are only read when a class/attendance filter bar is reachable. */
  needsCatalog: boolean
  /** Collectors are only read while the revenue tab is open. */
  needsCollectors: boolean
  fromDate: string
  toDate: string
}

export interface UseReportCatalogResult {
  catalog: ReportCatalog
  catalogStatus: LookupStatus
  collectorsStatus: LookupStatus
  retry: () => void
}

interface BaseSettled {
  attempt: number
  failed: boolean
  sports: CatalogSport[]
  courses: CatalogCourse[]
  classes: CatalogClass[]
}
interface CollectorsSettled {
  key: string
  failed: boolean
  collectors: CatalogCollector[]
}

/** Loads the authorized lookup data behind the report filters; aborts obsolete requests. */
export function useReportCatalog({
  needsCatalog,
  needsCollectors,
  fromDate,
  toDate,
}: UseReportCatalogOptions): UseReportCatalogResult {
  const [base, setBase] = useState<BaseSettled | null>(null)
  const [collectorsSettled, setCollectorsSettled] = useState<CollectorsSettled | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!needsCatalog) return
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([loadReportSports(signal), loadReportCourses(signal), loadReportClasses(signal)])
      .then(([sports, courses, classes]) => {
        if (!signal.aborted) setBase({ attempt, failed: false, sports, courses, classes })
      })
      .catch(() => {
        if (!signal.aborted) setBase({ attempt, failed: true, sports: [], courses: [], classes: [] })
      })
    return () => controller.abort()
  }, [needsCatalog, attempt])

  const rangeValid = validateDateRange(fromDate, toDate) === null
  const collectorsKey = `${fromDate}|${toDate}|${attempt}`
  useEffect(() => {
    if (!needsCollectors || !rangeValid) return
    const controller = new AbortController()
    const { signal } = controller
    loadReportCollectors({ fromDate, toDate }, signal)
      .then((collectors) => {
        if (!signal.aborted) setCollectorsSettled({ key: collectorsKey, failed: false, collectors })
      })
      .catch(() => {
        if (!signal.aborted) setCollectorsSettled({ key: collectorsKey, failed: true, collectors: [] })
      })
    return () => controller.abort()
  }, [needsCollectors, rangeValid, fromDate, toDate, collectorsKey])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const catalogStatus: LookupStatus = !needsCatalog
    ? 'idle'
    : base?.attempt === attempt
      ? base.failed ? 'error' : 'ready'
      : 'loading'
  const collectorsStatus: LookupStatus = !needsCollectors || !rangeValid
    ? 'idle'
    : collectorsSettled?.key === collectorsKey
      ? collectorsSettled.failed ? 'error' : 'ready'
      : 'loading'

  // Settled data of an earlier attempt/range stays visible while the next one loads, so the option
  // lists do not flicker empty; reconcileFilters never clears against a lookup that is not ready.
  const catalog = useMemo<ReportCatalog>(
    () => ({
      ...EMPTY_CATALOG,
      sports: base?.sports ?? [],
      courses: base?.courses ?? [],
      classes: base?.classes ?? [],
      collectors: collectorsSettled?.collectors ?? [],
    }),
    [base, collectorsSettled],
  )
  return { catalog, catalogStatus, collectorsStatus, retry }
}
