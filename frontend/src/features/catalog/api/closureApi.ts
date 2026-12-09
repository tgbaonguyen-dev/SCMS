import { MANAGEMENT_PAGE_SIZE, managementRecordPath } from '@/features/management/managementQuery'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import { VN_TIME_ZONE } from '@/utils/date'
import type {
  AffectedSessionDto,
  CancelSessionRequest,
  ClosureConflictPreviewDto,
  CreateHolidayClosureRequest,
  CreateRoomClosureRequest,
  HolidayClosureDto,
  PreviewHolidayClosureConflictsRequest,
  PreviewRoomClosureConflictsRequest,
  PushHolidaySessionRequest,
  RescheduleSessionRequest,
  RoomClosureDto,
  UpdateHolidayClosureRequest,
  UpdateRoomClosureRequest,
} from '../types/closure.types'

const ROOM_CLOSURES = '/api/room-closures'
const HOLIDAY_CLOSURES = '/api/holiday-closures'
const SESSIONS = '/api/sessions'

export interface RoomClosuresQuery {
  roomId?: number
  fromDate?: string
  toDate?: string
  page?: number
  pageSize?: number
}

/** Converts Vietnam local date (YYYY-MM-DD) + 24h time (HH:mm) to an offset ISO-8601 timestamp. */
export function vnDateTimeToIso(dateIso: string, timeHHmm: string): string {
  return `${dateIso}T${timeHHmm}:00+07:00`
}

/** Extracts Vietnam local date (YYYY-MM-DD) and 24h time (HH:mm) from an ISO timestamp. */
export function splitIsoToVnDateTime(iso: string): { date: string; time: string } {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) {
    return { date: '', time: '08:00' }
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(parsed)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00'
  const hour = pick('hour') === '24' ? '00' : pick('hour')
  return {
    date: `${pick('year')}-${pick('month')}-${pick('day')}`,
    time: `${hour}:${pick('minute')}`,
  }
}

/* --- G13: Room Closures (UC25) --- */

export function listRoomClosures(query: RoomClosuresQuery = {}, signal?: AbortSignal) {
  return httpRequest<PagedResult<RoomClosureDto>>(ROOM_CLOSURES, {
    query: { page: 1, pageSize: MANAGEMENT_PAGE_SIZE, ...query },
    signal,
  })
}

export function previewRoomClosureConflicts(
  body: PreviewRoomClosureConflictsRequest,
  signal?: AbortSignal,
) {
  return httpRequest<ClosureConflictPreviewDto>(`${ROOM_CLOSURES}/preview-conflicts`, {
    method: 'POST',
    body,
    signal,
  })
}

export function createRoomClosure(body: CreateRoomClosureRequest) {
  return httpRequest<RoomClosureDto>(ROOM_CLOSURES, {
    method: 'POST',
    body: { ...body, sessionActions: [] },
  })
}

export function updateRoomClosure(id: number, body: UpdateRoomClosureRequest) {
  return httpRequest<RoomClosureDto>(managementRecordPath(ROOM_CLOSURES, id), {
    method: 'PUT',
    body,
  })
}

export function getRoomClosureAffectedSessions(id: number, signal?: AbortSignal) {
  return httpRequest<ClosureConflictPreviewDto>(
    `${managementRecordPath(ROOM_CLOSURES, id)}/affected-sessions`,
    { signal },
  )
}

export function cancelRoomClosure(id: number) {
  return httpRequest<void>(managementRecordPath(ROOM_CLOSURES, id), {
    method: 'DELETE',
  })
}

/* --- G14: Holiday Closures (UC26) --- */

export function listHolidayClosures(year?: number, signal?: AbortSignal) {
  return httpRequest<HolidayClosureDto[]>(HOLIDAY_CLOSURES, {
    query: year ? { year } : undefined,
    signal,
  })
}

export function previewHolidayClosureConflicts(
  body: PreviewHolidayClosureConflictsRequest,
  signal?: AbortSignal,
) {
  return httpRequest<ClosureConflictPreviewDto>(`${HOLIDAY_CLOSURES}/preview-conflicts`, {
    method: 'POST',
    body,
    signal,
  })
}

export function createHolidayClosure(body: CreateHolidayClosureRequest) {
  return httpRequest<HolidayClosureDto>(HOLIDAY_CLOSURES, {
    method: 'POST',
    body: { ...body, sessionActions: [] },
  })
}

export function updateHolidayClosure(id: number, body: UpdateHolidayClosureRequest) {
  return httpRequest<HolidayClosureDto>(managementRecordPath(HOLIDAY_CLOSURES, id), {
    method: 'PUT',
    body,
  })
}

export function getHolidayClosureAffectedSessions(id: number, signal?: AbortSignal) {
  return httpRequest<ClosureConflictPreviewDto>(
    `${managementRecordPath(HOLIDAY_CLOSURES, id)}/affected-sessions`,
    { signal },
  )
}

export function pushHolidaySessionToEnd(
  closureId: number,
  sessionId: number,
  body: PushHolidaySessionRequest,
) {
  return httpRequest<AffectedSessionDto>(
    `${managementRecordPath(HOLIDAY_CLOSURES, closureId)}/sessions/${encodeURIComponent(String(sessionId))}/push-to-end`,
    {
      method: 'POST',
      body,
    },
  )
}

export function deleteHolidayClosure(id: number) {
  return httpRequest<void>(managementRecordPath(HOLIDAY_CLOSURES, id), {
    method: 'DELETE',
  })
}

/* --- Step 2 per-session resolution --- */

export function rescheduleAffectedSession(sessionId: number, body: RescheduleSessionRequest) {
  return httpRequest<unknown>(`${managementRecordPath(SESSIONS, sessionId)}/reschedule`, {
    method: 'PUT',
    body,
  })
}

export function cancelAffectedSession(sessionId: number, body: CancelSessionRequest) {
  return httpRequest<unknown>(`${managementRecordPath(SESSIONS, sessionId)}/cancel`, {
    method: 'POST',
    body,
  })
}
