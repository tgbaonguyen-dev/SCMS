import { httpRequest } from '@/lib/http/httpClient'

/* --- Backend DTO Contracts (SCMS.Business.Services.Training.Extended & Core) --- */

export interface BackendMemberSessionAttendanceDto {
  sessionId: number
  seqNo: number
  startsAt: string
  status: string
}

export interface BackendSessionResultMetricDto {
  name: string
  value: string
  unit?: string | null
}

export interface BackendMemberSessionResultDto {
  sessionId: number
  seqNo: number
  startsAt?: string | null
  completionLevel: number
  notes?: string | null
  metrics: BackendSessionResultMetricDto[]
}

export interface BackendTrainingPlanDto {
  id: number
  classId: number
  scope: string
  memberId?: number | null
  memberName?: string | null
  currentVersionNo: number
  title: string
  content: string
  effectiveDate: string
  effectiveTo: string
  createdAt: string
}

export interface BackendProgressNoteDto {
  id: number
  classId: number
  memberId: number
  memberName: string
  coachId: number
  coachName: string
  content: string
  createdAt: string
  updatedAt?: string | null
}

export interface BackendCoachMessageDto {
  id: number
  classId: number
  coachId: number
  coachName: string
  isClassWide: boolean
  title: string
  content: string
  isHomework: boolean
  dueDate?: string | null
  sendEmail: boolean
  sentAt: string
  isReadByMe?: boolean | null
  /** Recipients who have opened the message (UC47). */
  readCount: number
  /** Everyone the message was addressed to at send time. */
  totalRecipients: number
  /** Names of the recipients of a personal message; always empty for a whole-class message. */
  recipientNames: string[]
}

export interface BackendMemberClassTrainingSummaryDto {
  classId: number
  attendances: BackendMemberSessionAttendanceDto[]
  results: BackendMemberSessionResultDto[]
  trainingPlans: BackendTrainingPlanDto[]
  progressNotes: BackendProgressNoteDto[]
  messages: BackendCoachMessageDto[]
  myReview?: BackendClassReviewDto | null
}

export interface CreateClassReviewRequestDto {
  classRating: number
  coachRating: number
  comment?: string
}

export interface BackendClassReviewDto {
  id: number
  classId: number
  className: string
  coachId: number
  coachName: string
  memberId: number
  memberName: string
  classRating: number
  coachRating: number
  comment?: string | null
  createdAt: string
}

export type BackendMeasurementMethod = 'SCALE' | 'BODY_COMPOSITION' | 'TAPE' | 'OTHER'

export interface BackendBodyMeasurementDto {
  id: number
  memberId: number
  measuredOn: string
  method?: string | null
  weightKg?: number | null
  heightCm?: number | null
  bmi?: number | null
  bodyFatPct?: number | null
  skeletalMuscleKg?: number | null
  visceralFatLevel?: number | null
  bmrKcal?: number | null
  waistCm?: number | null
  hipCm?: number | null
  waistHipRatio?: number | null
  chestCm?: number | null
  armCm?: number | null
  thighCm?: number | null
  restingHr?: number | null
  bpSystolic?: number | null
  bpDiastolic?: number | null
  note?: string | null
  recordedBy: number
  canEdit: boolean
  createdAt: string
}

export interface SaveBodyMeasurementRequestDto {
  measuredOn: string
  method?: BackendMeasurementMethod
  weightKg?: number
  heightCm?: number
  bodyFatPct?: number
  skeletalMuscleKg?: number
  visceralFatLevel?: number
  bmrKcal?: number
  waistCm?: number
  hipCm?: number
  chestCm?: number
  armCm?: number
  thighCm?: number
  restingHr?: number
  bpSystolic?: number
  bpDiastolic?: number
  note?: string
}

/* --- REST API Functions (Authorize: Bearer JWT) --- */

/** UC47 (M08) — GET /api/members/me/classes/{classId}/training-summary */
export function getMyClassTrainingSummaryApi(
  classId: number | string,
  signal?: AbortSignal,
): Promise<BackendMemberClassTrainingSummaryDto> {
  return httpRequest<BackendMemberClassTrainingSummaryDto>(
    `/api/members/me/classes/${encodeURIComponent(String(classId))}/training-summary`,
    {
      method: 'GET',
      auth: true,
      signal,
    },
  )
}

/** UC46 (M08) — POST /api/coach-messages/{id}/mark-read */
export function markCoachMessageReadApi(
  messageId: number | string,
  signal?: AbortSignal,
): Promise<void> {
  return httpRequest<void>(
    `/api/coach-messages/${encodeURIComponent(String(messageId))}/mark-read`,
    {
      method: 'POST',
      auth: true,
      signal,
    },
  )
}

/** UC48 (M09) — POST /api/classes/{classId}/reviews */
export function createClassReviewApi(
  classId: number | string,
  payload: CreateClassReviewRequestDto,
  signal?: AbortSignal,
): Promise<BackendClassReviewDto> {
  return httpRequest<BackendClassReviewDto>(
    `/api/classes/${encodeURIComponent(String(classId))}/reviews`,
    {
      method: 'POST',
      auth: true,
      body: payload,
      signal,
    },
  )
}

/** UC50 (M13) — GET /api/members/{memberId}/body-measurements */
export function getBodyMeasurementsApi(
  memberId: number | string,
  query?: { fromDate?: string; toDate?: string },
  signal?: AbortSignal,
): Promise<BackendBodyMeasurementDto[]> {
  return httpRequest<BackendBodyMeasurementDto[]>(
    `/api/members/${encodeURIComponent(String(memberId))}/body-measurements`,
    {
      method: 'GET',
      auth: true,
      query,
      signal,
    },
  )
}

/** UC50 (M13) — POST /api/members/{memberId}/body-measurements */
export function createBodyMeasurementApi(
  memberId: number | string,
  payload: SaveBodyMeasurementRequestDto,
  signal?: AbortSignal,
): Promise<BackendBodyMeasurementDto> {
  return httpRequest<BackendBodyMeasurementDto>(
    `/api/members/${encodeURIComponent(String(memberId))}/body-measurements`,
    {
      method: 'POST',
      auth: true,
      body: payload,
      signal,
    },
  )
}

/** UC50 (M13) — PUT /api/body-measurements/{id} */
export function updateBodyMeasurementApi(
  id: number | string,
  payload: SaveBodyMeasurementRequestDto,
  signal?: AbortSignal,
): Promise<BackendBodyMeasurementDto> {
  return httpRequest<BackendBodyMeasurementDto>(
    `/api/body-measurements/${encodeURIComponent(String(id))}`,
    {
      method: 'PUT',
      auth: true,
      body: payload,
      signal,
    },
  )
}

/** UC50 (M13) — DELETE /api/body-measurements/{id} */
export function deleteBodyMeasurementApi(
  id: number | string,
  signal?: AbortSignal,
): Promise<void> {
  return httpRequest<void>(`/api/body-measurements/${encodeURIComponent(String(id))}`, {
    method: 'DELETE',
    auth: true,
    signal,
  })
}
