import { listAll, listCourses, listSports } from '@/features/catalog/api/catalogApi'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import type { CatalogClass, CatalogCollector, CatalogCourse, CatalogSport } from '../utils/reportFilters'
import { getRevenueReportApi } from './managerApi'

/**
 * Lookup data for the report filters. Every call is an endpoint the signed-in role may already
 * read (sports and courses: any user; classes: Manager, Receptionist, Coach - a Coach only gets
 * their own classes). Nothing here is a hard-coded option list.
 */
export async function loadReportSports(signal?: AbortSignal): Promise<CatalogSport[]> {
  const sports = await listAll((query, s) => listSports(query, s), signal)
  return sports.map((s) => ({ id: s.id, name: s.name }))
}

export async function loadReportCourses(signal?: AbortSignal): Promise<CatalogCourse[]> {
  const courses = await listAll((query, s) => listCourses(query, s), signal)
  return courses.map((c) => ({ id: c.id, sportId: c.sportId, name: c.name }))
}

interface ClassLookupRow {
  id: number
  sportId: number
  courseId: number
  coachId: number
  name: string
  coachName: string
}

export async function loadReportClasses(signal?: AbortSignal): Promise<CatalogClass[]> {
  const rows = await listAll<ClassLookupRow>(
    (query, s) => httpRequest<PagedResult<ClassLookupRow>>('/api/classes', { query: { ...query }, signal: s }),
    signal,
  )
  return rows.map((c) => ({
    id: c.id,
    sportId: c.sportId,
    courseId: c.courseId,
    coachId: c.coachId,
    name: c.name,
    coachName: c.coachName,
  }))
}

/**
 * Cash collectors of a date range, read from the revenue report itself (the only authorized source
 * for a Receptionist; staff management is Manager-only). Requested without any other filter so the
 * option list does not shrink to the current selection.
 */
export async function loadReportCollectors(
  range: { fromDate: string; toDate: string },
  signal?: AbortSignal,
): Promise<CatalogCollector[]> {
  const report = await getRevenueReportApi({ ...range }, signal)
  const seen = new Map<number, string>()
  for (const row of report.cashByCollector) seen.set(row.collectorId, row.collectorName)
  return [...seen.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
    .map(([id, name]) => ({ id, name }))
}
