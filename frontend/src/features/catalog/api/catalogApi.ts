import { managementRecordPath, MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult, QueryParamValue } from '@/types/api.types'
import type {
  CourseDto,
  CourseInput,
  EquipmentDto,
  EquipmentInput,
  RoomDetailDto,
  RoomEquipmentDto,
  RoomEquipmentInput,
  RoomInput,
  RoomListItemDto,
  SportDto,
  SportInput,
} from '../types/catalog.types'

const SPORTS = '/api/sports'
const ROOMS = '/api/rooms'
const EQUIPMENT = '/api/equipment'
const COURSES = '/api/courses'
/** Server-side maximum (PaginationParams.MaxPageSize). */
const MAX_PAGE_SIZE = 100

export interface ListQuery {
  search?: string
  page?: number
  pageSize?: number
}

function list<T>(path: string, query: Record<string, QueryParamValue>, signal?: AbortSignal) {
  return httpRequest<PagedResult<T>>(path, {
    query: { page: 1, pageSize: MANAGEMENT_PAGE_SIZE, ...query },
    signal,
  })
}

/** Reads every page, for pickers and totals that must not stop at the first page. */
export async function listAll<T>(
  load: (query: ListQuery, signal?: AbortSignal) => Promise<PagedResult<T>>,
  signal?: AbortSignal,
): Promise<T[]> {
  const items: T[] = []
  for (let page = 1; ; page += 1) {
    const result = await load({ page, pageSize: MAX_PAGE_SIZE }, signal)
    items.push(...result.items)
    if (!result.items.length || items.length >= result.totalCount) return items
  }
}

export const listSports = (query: ListQuery & { status?: string }, signal?: AbortSignal) =>
  list<SportDto>(SPORTS, { ...query }, signal)
export const createSport = (body: SportInput) =>
  httpRequest<SportDto>(SPORTS, { method: 'POST', body })
/** The server keeps the current status when `status` is omitted. */
export const updateSport = (id: number, body: SportInput & { status?: SportDto['status'] }) =>
  httpRequest<SportDto>(managementRecordPath(SPORTS, id), { method: 'PUT', body })
export const getSport = (id: number, signal?: AbortSignal) =>
  httpRequest<SportDto>(managementRecordPath(SPORTS, id), { signal })
export const deleteSport = (id: number) =>
  httpRequest<void>(managementRecordPath(SPORTS, id), { method: 'DELETE' })

// Room and equipment reads are the reusable interface for other features (SCMS-33, C09):
// any signed-in role may call them, and room items already carry their equipment lines.
export const listRooms = (
  query: ListQuery & { sportId?: number; status?: string; minCapacity?: number },
  signal?: AbortSignal,
) => list<RoomListItemDto>(ROOMS, { ...query }, signal)
export const getRoom = (id: number, signal?: AbortSignal) =>
  httpRequest<RoomDetailDto>(managementRecordPath(ROOMS, id), { signal })
export const listEquipment = (query: ListQuery & { category?: string }, signal?: AbortSignal) =>
  list<EquipmentDto>(EQUIPMENT, { ...query }, signal)
export const getEquipment = (id: number, signal?: AbortSignal) =>
  httpRequest<EquipmentDto>(managementRecordPath(EQUIPMENT, id), { signal })

export const createRoom = (body: RoomInput) =>
  httpRequest<RoomDetailDto>(ROOMS, { method: 'POST', body })
export const updateRoom = (id: number, body: RoomInput) =>
  httpRequest<RoomDetailDto>(managementRecordPath(ROOMS, id), { method: 'PUT', body })
/** Replaces the room's whole assignment list: send every line that must remain. */
export const replaceRoomEquipment = (id: number, items: RoomEquipmentInput[]) =>
  httpRequest<RoomEquipmentDto[]>(`${managementRecordPath(ROOMS, id)}/equipment`, {
    method: 'PUT',
    body: { items },
  })

export const createEquipment = (body: EquipmentInput) =>
  httpRequest<EquipmentDto>(EQUIPMENT, { method: 'POST', body })
export const updateEquipment = (id: number, body: EquipmentInput) =>
  httpRequest<EquipmentDto>(managementRecordPath(EQUIPMENT, id), { method: 'PUT', body })
export const deleteEquipment = (id: number) =>
  httpRequest<void>(managementRecordPath(EQUIPMENT, id), { method: 'DELETE' })

export const listCourses = (
  query: ListQuery & { sportId?: number; status?: string },
  signal?: AbortSignal,
) => list<CourseDto>(COURSES, { ...query }, signal)
export const getCourse = (id: number, signal?: AbortSignal) =>
  httpRequest<CourseDto>(managementRecordPath(COURSES, id), { signal })
export const createCourse = (body: CourseInput) =>
  httpRequest<CourseDto>(COURSES, { method: 'POST', body })
export const updateCourse = (id: number, body: CourseInput) =>
  httpRequest<CourseDto>(managementRecordPath(COURSES, id), { method: 'PUT', body })
export const discontinueCourse = (id: number) =>
  httpRequest<CourseDto>(`${managementRecordPath(COURSES, id)}/discontinue`, { method: 'POST' })
export const reopenCourse = (id: number) =>
  httpRequest<CourseDto>(`${managementRecordPath(COURSES, id)}/reopen`, { method: 'POST' })
export const deleteCourse = (id: number) =>
  httpRequest<void>(managementRecordPath(COURSES, id), { method: 'DELETE' })
