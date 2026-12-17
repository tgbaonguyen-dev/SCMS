import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import type {
  BackendClassReviewDto,
  BackendCoachMessageDto,
  BackendProgressNoteDto,
  BackendSessionResultMetricDto,
  BackendTrainingPlanDto,
} from './trainingApi'

/* --- Backend DTO Contracts (SCMS.Business.Services.Training.Core & Extended) --- */

export interface StaffClassSessionDto {
  id: number
  seqNo: number
  startsAt: string
  endsAt: string
  roomId: number
  roomName: string
  coachId: number
  coachName: string
  status: string
}

export interface StaffClassRosterItemDto {
  enrollmentId: number
  memberId: number
  memberName: string
  memberCode?: string | null
  status: string
  trainingGoal?: string | null
  hasHealthFlag?: boolean | null
  injuryNote?: string | null
  aiConsent?: boolean | null
}

export interface StaffClassDetailDto {
  id: number
  name: string
  courseName: string
  sportName: string
  coachId: number
  coachName: string
  startDate: string
  endDate: string
  status: string
  sessions: StaffClassSessionDto[]
  roster: StaffClassRosterItemDto[]
}

export interface SessionAttendanceItemDto {
  memberId: number
  memberName: string
  memberCode?: string | null
  avatarUrl?: string | null
  status?: 'PRESENT' | 'LATE' | 'ABSENT' | string | null
  recordedAt?: string | null
}

export interface SessionAttendanceResponseDto {
  sessionId: number
  isEditable: boolean
  items: SessionAttendanceItemDto[]
}

export interface SaveAttendancesRequestDto {
  items: Array<{
    memberId: number
    status: 'PRESENT' | 'LATE' | 'ABSENT'
  }>
  overrideReason?: string
}

export interface SessionResultItemDto {
  memberId: number
  memberName: string
  completionLevel?: number | null
  notes?: string | null
  metrics: BackendSessionResultMetricDto[]
  recordedAt?: string | null
}

export interface SessionResultsResponseDto {
  sessionId: number
  isEditable: boolean
  items: SessionResultItemDto[]
}

export interface SaveSessionResultsRequestDto {
  items: Array<{
    memberId: number
    completionLevel: number
    notes?: string
    metrics: BackendSessionResultMetricDto[]
  }>
  overrideReason?: string
}

export interface CreateTrainingPlanRequestDto {
  scope: 'CLASS' | 'MEMBER'
  memberId?: number
  title: string
  content: string
  effectiveDate: string
  effectiveTo?: string
}

export interface UpdateTrainingPlanRequestDto {
  title: string
  content: string
  effectiveDate: string
  effectiveTo?: string
  changeNote?: string
}

export interface ClassMemberProfileDto {
  classId: number
  memberId: number
  fullName: string
  memberCode?: string | null
  gender?: string | null
  birthYear?: number | null
  age?: number | null
  trainingGoal?: string | null
  injuryNote?: string | null
  hasHealthFlag: boolean
  healthDeclaration?: (boolean | null)[] | null
  healthNote?: string | null
}

export interface SendCoachMessageRequestDto {
  recipientScope: 'CLASS' | 'MEMBER'
  memberIds?: number[]
  title: string
  content: string
  isHomework: boolean
  dueDate?: string
  sendEmail: boolean
}

export interface CoachReviewSummaryDto {
  reviewCount: number
  minReviewsRequired: number
  meetsMinReviews: boolean
  avgClassRating?: number | null
  avgCoachRating?: number | null
  anonymousComments: string[]
}

/* --- 100% Real Backend REST API Functions --- */

export async function listStaffClassesWithDetailsApi(
  coachId?: number | string,
  signal?: AbortSignal,
): Promise<StaffClassDetailDto[]> {
  // The backend filter by coachId already includes classes where the coach teaches a
  // substitute session, so every page must be read to avoid hiding substitute classes.
  const PAGE_SIZE = 50
  const base: Array<{ id: number }> = []
  for (let page = 1; page <= 20; page += 1) {
    const listRes = await httpRequest<PagedResult<{ id: number }>>('/api/classes', {
      method: 'GET',
      auth: true,
      query: {
        coachId: coachId !== undefined && coachId !== '' ? Number(coachId) : undefined,
        page,
        pageSize: PAGE_SIZE,
      },
      signal,
    })
    const items = listRes.items ?? []
    base.push(...items)
    if (items.length < PAGE_SIZE || base.length >= (listRes.totalCount ?? 0)) break
  }
  const details = await Promise.allSettled(
    base.map((c) =>
      httpRequest<StaffClassDetailDto>(`/api/classes/${c.id}`, {
        method: 'GET',
        auth: true,
        signal,
      }),
    ),
  )
  return details
    .filter((r): r is PromiseFulfilledResult<StaffClassDetailDto> => r.status === 'fulfilled')
    .map((r) => r.value)
}

/** C03 — GET /api/sessions/{sessionId}/attendances */
export function getSessionAttendancesApi(
  sessionId: number | string,
  signal?: AbortSignal,
): Promise<SessionAttendanceResponseDto> {
  return httpRequest<SessionAttendanceResponseDto>(
    `/api/sessions/${encodeURIComponent(String(sessionId))}/attendances`,
    { method: 'GET', auth: true, signal },
  )
}

/** C03 — PUT /api/sessions/{sessionId}/attendances */
export function saveSessionAttendancesApi(
  sessionId: number | string,
  payload: SaveAttendancesRequestDto,
  signal?: AbortSignal,
): Promise<SessionAttendanceResponseDto> {
  return httpRequest<SessionAttendanceResponseDto>(
    `/api/sessions/${encodeURIComponent(String(sessionId))}/attendances`,
    { method: 'PUT', auth: true, body: payload, signal },
  )
}

/** C03 — GET /api/sessions/{sessionId}/results */
export function getSessionResultsApi(
  sessionId: number | string,
  signal?: AbortSignal,
): Promise<SessionResultsResponseDto> {
  return httpRequest<SessionResultsResponseDto>(
    `/api/sessions/${encodeURIComponent(String(sessionId))}/results`,
    { method: 'GET', auth: true, signal },
  )
}

/** C03 — PUT /api/sessions/{sessionId}/results */
export function saveSessionResultsApi(
  sessionId: number | string,
  payload: SaveSessionResultsRequestDto,
  signal?: AbortSignal,
): Promise<SessionResultsResponseDto> {
  return httpRequest<SessionResultsResponseDto>(
    `/api/sessions/${encodeURIComponent(String(sessionId))}/results`,
    { method: 'PUT', auth: true, body: payload, signal },
  )
}

/** C04 — POST /api/classes/{classId}/training-plans */
export function createTrainingPlanApi(
  classId: number | string,
  payload: CreateTrainingPlanRequestDto,
  signal?: AbortSignal,
): Promise<BackendTrainingPlanDto> {
  return httpRequest<BackendTrainingPlanDto>(
    `/api/classes/${encodeURIComponent(String(classId))}/training-plans`,
    { method: 'POST', auth: true, body: payload, signal },
  )
}

/** C04 — PUT /api/training-plans/{id} */
export function updateTrainingPlanApi(
  planId: number | string,
  payload: UpdateTrainingPlanRequestDto,
  signal?: AbortSignal,
): Promise<BackendTrainingPlanDto> {
  return httpRequest<BackendTrainingPlanDto>(
    `/api/training-plans/${encodeURIComponent(String(planId))}`,
    { method: 'PUT', auth: true, body: payload, signal },
  )
}

/** C04 — DELETE /api/training-plans/{id} (soft delete, 204 No Content) */
export async function deleteTrainingPlanApi(
  planId: number | string,
  signal?: AbortSignal,
): Promise<void> {
  await httpRequest<void>(`/api/training-plans/${encodeURIComponent(String(planId))}`, {
    method: 'DELETE',
    auth: true,
    signal,
  })
}

/** C06 — GET /api/classes/{classId}/members/{memberId} */
export function getClassMemberProfileApi(
  classId: number | string,
  memberId: number | string,
  signal?: AbortSignal,
): Promise<ClassMemberProfileDto> {
  return httpRequest<ClassMemberProfileDto>(
    `/api/classes/${encodeURIComponent(String(classId))}/members/${encodeURIComponent(String(memberId))}`,
    { method: 'GET', auth: true, signal },
  )
}

/** C06 — GET /api/classes/{classId}/progress-notes */
export function getClassProgressNotesApi(
  classId: number | string,
  query?: { memberId?: number | string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<PagedResult<BackendProgressNoteDto>> {
  return httpRequest<PagedResult<BackendProgressNoteDto>>(
    `/api/classes/${encodeURIComponent(String(classId))}/progress-notes`,
    {
      method: 'GET',
      auth: true,
      query: {
        memberId: query?.memberId ? Number(query.memberId) : undefined,
        page: query?.page ?? 1,
        pageSize: query?.pageSize ?? 20,
      },
      signal,
    },
  )
}

/** C06 — POST /api/classes/{classId}/progress-notes */
export function createProgressNoteApi(
  classId: number | string,
  payload: { memberId: number; content: string },
  signal?: AbortSignal,
): Promise<BackendProgressNoteDto> {
  return httpRequest<BackendProgressNoteDto>(
    `/api/classes/${encodeURIComponent(String(classId))}/progress-notes`,
    { method: 'POST', auth: true, body: payload, signal },
  )
}

/** C06 — PUT /api/progress-notes/{id} */
export function updateProgressNoteApi(
  noteId: number | string,
  payload: { content: string },
  signal?: AbortSignal,
): Promise<BackendProgressNoteDto> {
  return httpRequest<BackendProgressNoteDto>(
    `/api/progress-notes/${encodeURIComponent(String(noteId))}`,
    { method: 'PUT', auth: true, body: payload, signal },
  )
}

/** C06 — DELETE /api/progress-notes/{id} */
export function deleteProgressNoteApi(
  noteId: number | string,
  signal?: AbortSignal,
): Promise<void> {
  return httpRequest<void>(`/api/progress-notes/${encodeURIComponent(String(noteId))}`, {
    method: 'DELETE',
    auth: true,
    signal,
  })
}

/** C03 / C07 — GET /api/classes/{classId}/messages */
export function getClassMessagesApi(
  classId: number | string,
  query?: { page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<PagedResult<BackendCoachMessageDto>> {
  return httpRequest<PagedResult<BackendCoachMessageDto>>(
    `/api/classes/${encodeURIComponent(String(classId))}/messages`,
    {
      method: 'GET',
      auth: true,
      query: { page: query?.page ?? 1, pageSize: query?.pageSize ?? 20 },
      signal,
    },
  )
}

/** C07 — POST /api/classes/{classId}/messages */
export function sendClassMessageApi(
  classId: number | string,
  payload: SendCoachMessageRequestDto,
  signal?: AbortSignal,
): Promise<BackendCoachMessageDto> {
  return httpRequest<BackendCoachMessageDto>(
    `/api/classes/${encodeURIComponent(String(classId))}/messages`,
    { method: 'POST', auth: true, body: payload, signal },
  )
}

interface ReviewPage extends PagedResult<BackendClassReviewDto> {
  averageClassRating: number | null
  averageCoachRating: number | null
}

/** G18 — GET /api/reviews (MANAGER only) */
export function getManagerReviewsApi(
  query?: { classId?: number | string; coachId?: number | string; page?: number; pageSize?: number },
  signal?: AbortSignal,
): Promise<ReviewPage> {
  return httpRequest<ReviewPage>('/api/reviews', {
    method: 'GET',
    auth: true,
    query: {
      classId: query?.classId ? Number(query.classId) : undefined,
      coachId: query?.coachId ? Number(query.coachId) : undefined,
      page: query?.page ?? 1,
      pageSize: query?.pageSize ?? 20,
    },
    signal,
  })
}

/** Coach Anonymous Review Summary — GET /api/coaches/me/reviews/summary */
export function getCoachReviewSummaryApi(
  classId?: number | string,
  signal?: AbortSignal,
): Promise<CoachReviewSummaryDto> {
  return httpRequest<CoachReviewSummaryDto>('/api/coaches/me/reviews/summary', {
    method: 'GET',
    auth: true,
    query: { classId: classId ? Number(classId) : undefined },
    signal,
  })
}
