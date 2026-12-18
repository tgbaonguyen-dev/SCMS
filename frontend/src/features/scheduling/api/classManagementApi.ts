import type { StaffDirectoryEntry } from '@/features/admin/api/staffManagementApi'
import { listAll } from '@/features/catalog/api/catalogApi'
import { MANAGEMENT_PAGE_SIZE, managementRecordPath } from '@/features/management/managementQuery'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import type {
  CalendarSession,
  ClassDetail,
  ClassListItem,
  CreateClassInput,
  EligibleRoom,
  PreviewScheduleInput,
  SchedulePreview,
  SessionCalendarQuery,
  UpdateClassInput,
} from '../types/classManagement.types'

const CLASSES = '/api/classes'
const SESSIONS = '/api/sessions'
const classPath = (id: number) => managementRecordPath(CLASSES, id)
const sessionPath = (id: number) => managementRecordPath(SESSIONS, id)

export interface ClassListQuery {
  pageSize?: number
  search: string
  page: number
  status: string
  sportId?: number
  coachId?: number
}

export function listClasses(query: ClassListQuery, signal?: AbortSignal) {
  return httpRequest<PagedResult<ClassListItem>>(CLASSES, {
    query: { pageSize: MANAGEMENT_PAGE_SIZE, ...query }, signal,
  })
}

export const getClass = (id: number, signal?: AbortSignal) =>
  httpRequest<ClassDetail>(classPath(id), { signal })

export const getEligibleRooms = (courseId: number, maxStudents: number, signal?: AbortSignal) =>
  httpRequest<EligibleRoom[]>(`${CLASSES}/eligible-rooms`, { query: { courseId, maxStudents }, signal })

export const previewSchedule = (body: PreviewScheduleInput, signal?: AbortSignal) =>
  httpRequest<SchedulePreview>(`${CLASSES}/preview-schedule`, { method: 'POST', body, signal })

export const createClass = (body: CreateClassInput) =>
  httpRequest<ClassDetail>(CLASSES, { method: 'POST', body })

export const updateClass = (id: number, body: UpdateClassInput) =>
  httpRequest<ClassDetail>(classPath(id), { method: 'PUT', body })

export const openClass = (id: number) =>
  httpRequest<ClassDetail>(`${classPath(id)}/open`, { method: 'POST' })

export const changeClassCoach = (id: number, newCoachId: number, reason: string) =>
  httpRequest<ClassDetail>(`${classPath(id)}/change-coach`, { method: 'POST', body: { newCoachId, reason } })

export const cancelClass = (id: number, reason: string, isEmergency: boolean) =>
  httpRequest<ClassDetail>(`${classPath(id)}/cancel`, { method: 'POST', body: { reason, isEmergency } })

export const deleteDraftClass = (id: number) =>
  httpRequest<void>(classPath(id), { method: 'DELETE' })

/** Dates are Vietnam calendar days, both inclusive. Draft sessions are not returned. */
export const listSharedClasses = (classId: number, signal: AbortSignal) =>
  httpRequest<number[]>(`${SESSIONS}/shared-classes`, { query: { classId }, signal })

export const listSessions = (query: SessionCalendarQuery, signal?: AbortSignal) =>
  httpRequest<CalendarSession[]>(SESSIONS, { query: { ...query }, signal })

/** The signed-in Coach's own sessions, including those taught as a substitute. */
export const listMyCoachSchedule = (query: Pick<SessionCalendarQuery, 'fromDate' | 'toDate'>, signal?: AbortSignal) =>
  httpRequest<CalendarSession[]>('/api/coaches/me/schedule', { query: { ...query }, signal })

export const substituteSessionCoach = (id: number, substituteCoachId: number, reason: string) =>
  httpRequest<unknown>(`${sessionPath(id)}/substitute-coach`, { method: 'POST', body: { substituteCoachId, reason } })

export type CoachOption = Pick<StaffDirectoryEntry, 'id' | 'fullName' | 'sportIds'>

/** Every active Coach, for pickers. */
export function listActiveCoaches(signal?: AbortSignal): Promise<CoachOption[]> {
  return listAll<StaffDirectoryEntry>(
    (query, innerSignal) => httpRequest('/api/staff', {
      query: { ...query, roleCode: 'COACH', status: 'ACTIVE' }, signal: innerSignal,
    }),
    signal,
  )
}
