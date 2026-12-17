import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult, PaginationQuery } from '@/types/api.types'
import { ORDER_STATUS, ORDER_TYPE, type PaymentOrder } from '@/features/payments/types/payment.types'
import {
  CLASS_LEVEL,
  type ClassLevel,
  type MemberClassSession,
  type MemberEnrollment,
  type OpenClassItem,
} from '../types/scheduling.types'
import { formatDateVn } from '@/utils/date'

/* --- Backend DTO Contracts (SCMS.Business.Services.Public & Scheduling.Enrollments) --- */

export interface PublicClassesQuery extends PaginationQuery {
  sportId?: number | string
  courseId?: number | string
  level?: string
  fromDate?: string
  toDate?: string
}

/** Matches ClassSessionItemDto */
export interface BackendClassSessionItemDto {
  id: number
  seqNo: number
  startsAt: string
  endsAt: string
  roomId: number
  roomName: string
  coachId: number
  coachName: string
  isSubstitute: boolean
  status: string
  cancelReason?: string | null
}

/** Matches PublicClassListItemDto & PublicClassDetailDto */
export interface BackendPublicClassDto {
  id: number
  name: string
  courseId?: number
  courseName: string
  sportId?: number
  sportName: string
  level?: string | null
  learningOutcomes?: string | null
  syllabus?: string | null
  coachId: number
  coachName: string
  roomName: string
  maxStudents: number
  seatsLeft: number
  seatBadge: 'AVAILABLE' | 'ALMOST_FULL' | 'FULL' | string
  price: number
  refundDeadline?: string | null
  startDate: string
  endDate: string
  daysOfWeek: number[]
  startTime: string
  endTime: string
  status?: string
  sessions?: BackendClassSessionItemDto[]
}

/** Matches MemberScheduleSessionDto */
export interface BackendMemberScheduleSessionDto {
  recognizedAmount?: number | null
  classStatus?: string
  sessionId: number
  classId: number
  className: string
  sportName: string
  seqNo: number
  startsAt: string
  endsAt: string
  roomName: string
  coachName: string
  status: string
  enrollmentId?: number | null
  canCancel: boolean
  refundDeadline?: string | null
}

/** Matches MemberPendingOrderDto */
export interface BackendMemberPendingOrderDto {
  enrollmentId?: number | null
  orderId: number
  orderCode: string
  orderType: string
  amount: number
  expiresAt: string
  targetName: string
}

/** Matches MemberActiveMembershipSummaryDto */
export interface BackendMemberActiveMembershipSummaryDto {
  membershipId: number
  planName: string
  startDate: string
  endDate: string
  status: string
}

/** Matches MemberTodoItemDto */
export interface BackendMemberTodoItemDto {
  type: string
  title: string
  referenceId: number
  deadline?: string | null
  /** CANCELLED_CLASS_CHOICE only: the cancelled class and what the member paid for it. */
  classId?: number | null
  className?: string | null
  sportName?: string | null
  paidAmountVnd?: number | null
  cancelledReason?: string | null
}

/** Matches MemberScheduleResponse */
export interface BackendMemberScheduleResponse {
  sessions: BackendMemberScheduleSessionDto[]
  pendingOrders: BackendMemberPendingOrderDto[]
}

/** Matches MemberDashboardDto */
export interface BackendMemberDashboardResponse {
  upcomingSessions: BackendMemberScheduleSessionDto[]
  activeMembership?: BackendMemberActiveMembershipSummaryDto | null
  pendingOrders: BackendMemberPendingOrderDto[]
  todoItems: BackendMemberTodoItemDto[]
}

/** Matches CreateEnrollmentRequest */
export interface CreateEnrollmentRequest {
  classId: number
  memberId?: number
  paymentMethod?: 'VIETQR' | 'CASH'
}

/** Matches EnrollmentResultDto */
export interface BackendEnrollmentResultDto {
  enrollmentId: number
  classId: number
  className: string
  memberId: number
  status: string
  orderId?: number | null
  orderCode?: string | null
  amount?: number | null
  expiresAt?: string | null
  priceDiff?: number | null
  transferredToEnrollmentId?: number | null
}

/** Matches CancelledClassChoiceRequest */
export interface SubmitCancelledClassChoiceRequest {
  choice: 'REFUND' | 'TRANSFER'
  targetClassId?: number
}

/* --- Helpers & Mappers --- */

const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'

const DAY_SHORT: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}

function normalizeTimeShort(raw?: string | null): string {
  if (!raw) return '18:00'
  // Pure TimeOnly like "18:00:00" or "08:00"
  if (!raw.includes('T')) {
    return raw.slice(0, 5)
  }
  // ISO DateTime (timestamptz UTC from PostgreSQL) -> convert to Vietnam time (UTC+7)
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime())) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: VN_TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(parsed)
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '18'
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
    return `${hour === '24' ? '00' : hour}:${minute}`
  }
  const tIndex = raw.indexOf('T')
  return raw.slice(tIndex + 1, tIndex + 6)
}

function extractIsoDate(isoDateTime: string): string {
  if (!isoDateTime) return ''
  if (!isoDateTime.includes('T')) {
    return isoDateTime.slice(0, 10)
  }
  const parsed = new Date(isoDateTime)
  if (!Number.isNaN(parsed.getTime())) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: VN_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsed)
    const y = parts.find((p) => p.type === 'year')?.value
    const m = parts.find((p) => p.type === 'month')?.value
    const d = parts.find((p) => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  }
  return isoDateTime.slice(0, 10)
}

function getIsoDayOfWeek(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number)
  if (!y || !m || !d) return 1
  const raw = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return raw === 0 ? 7 : raw
}

function normalizeClassLevel(level?: string | null): ClassLevel {
  const lower = (level ?? '').toLowerCase()
  if (lower.includes('advanced') || lower.includes('nâng cao')) return CLASS_LEVEL.Advanced
  if (lower.includes('intermediate') || lower.includes('trung cấp')) return CLASS_LEVEL.Intermediate
  return CLASS_LEVEL.Basic
}

function formatDaysLabel(daysOfWeek: number[], startTime: string, endTime: string): string {
  const dayNames = daysOfWeek.map((d) => DAY_SHORT[d] ?? `T${d}`).join(' – ')
  return `${dayNames} · ${startTime}–${endTime}`
}

export function mapPublicClassDtoToUi(dto: BackendPublicClassDto): OpenClassItem {
  const capacity = dto.maxStudents
  const enrolledCount = Math.max(0, capacity - dto.seatsLeft)
  const daysOfWeek = dto.daysOfWeek?.length ? dto.daysOfWeek : [1, 3, 5]
  const startTime = normalizeTimeShort(dto.startTime)
  const endTime = normalizeTimeShort(dto.endTime)

  const syllabus =
    typeof dto.syllabus === 'string' && dto.syllabus.trim()
      ? [{ label: 'Đề cương khóa học', content: dto.syllabus }]
      : []

  const previewSessions = (dto.sessions ?? []).map((s, idx) => {
    const dateIso = extractIsoDate(s.startsAt)
    const isoDay = getIsoDayOfWeek(dateIso)
    return {
      index: s.seqNo || idx + 1,
      dayLabel: `${DAY_SHORT[isoDay] ?? ''} · ${formatDateVn(dateIso)}`,
      dateIso,
      timeRange: `${normalizeTimeShort(s.startsAt)} – ${normalizeTimeShort(s.endsAt)}`,
      roomName: s.roomName,
    }
  })

  return {
    id: String(dto.id),
    name: dto.name,
    sportId: dto.sportId ? String(dto.sportId) : undefined,
    sportName: dto.sportName,
    courseId: dto.courseId ? String(dto.courseId) : undefined,
    courseName: dto.courseName || dto.name,
    level: normalizeClassLevel(dto.level),
    totalSessions: dto.sessions?.length ?? 0,
    priceVnd: dto.price,
    refundDeadline: dto.refundDeadline,
    capacity,
    enrolledCount,
    seatBadge: dto.seatBadge,
    startDateIso: dto.startDate,
    scheduleRuleLabel: formatDaysLabel(daysOfWeek, startTime, endTime),
    daysOfWeek,
    startTime,
    endTime,
    roomName: dto.roomName || 'Phòng tập Kinetra',
    roomLocation: 'Kinetra Sports Center',
    roomCapacity: undefined,
    roomEquipmentSummary: '',
    coachId: dto.coachId ? String(dto.coachId) : undefined,
    coachName: dto.coachName || 'Huấn luyện viên Kinetra',
    coachRating: null,
    coachReviewCount: 0,
    coachBio: '',
    outcome:
      dto.learningOutcomes || 'Hoàn thiện kỹ thuật nền tảng và nâng cao thể lực theo giáo trình.',
    syllabus,
    previewSessions,
  }
}

export function mapScheduleSessionDtoToUi(
  dto: BackendMemberScheduleSessionDto,
  totalSessionsByClass?: Map<number, number>,
): MemberClassSession {
  const dateIso = extractIsoDate(dto.startsAt)
  const upperStatus = dto.status.toUpperCase()
  const status: MemberClassSession['status'] =
    upperStatus === 'COMPLETED'
      ? 'Completed'
      : upperStatus === 'CANCELLED'
        ? 'Cancelled'
        : 'Scheduled'

  return {
    id: String(dto.sessionId),
    enrollmentId: String(dto.enrollmentId ?? dto.classId),
    classId: String(dto.classId),
    className: dto.className,
    sportName: dto.sportName,
    sessionNumber: dto.seqNo,
    totalSessions: totalSessionsByClass?.get(dto.classId) ?? Math.max(dto.seqNo, 12),
    dateIso,
    dayOfWeek: getIsoDayOfWeek(dateIso),
    startTime: normalizeTimeShort(dto.startsAt),
    endTime: normalizeTimeShort(dto.endsAt),
    roomName: dto.roomName,
    coachName: dto.coachName,
    status,
  }
}

export function deriveEnrollmentsFromSessions(
  sessions: BackendMemberScheduleSessionDto[],
): MemberEnrollment[] {
  const byEnrollment = new Map<string, BackendMemberScheduleSessionDto[]>()
  for (const s of sessions) {
    const key = String(s.enrollmentId ?? s.classId)
    const list = byEnrollment.get(key) ?? []
    list.push(s)
    byEnrollment.set(key, list)
  }

  const results: MemberEnrollment[] = []
  for (const [enrollmentKey, classSessions] of byEnrollment.entries()) {
    const sorted = [...classSessions].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    const first = sorted[0]
    if (!first) continue
    const startDateIso = extractIsoDate(first.startsAt)
    const startTime = normalizeTimeShort(first.startsAt)
    const endTime = normalizeTimeShort(first.endsAt)
    const uniqueDays = Array.from(
      new Set(sorted.map((item) => getIsoDayOfWeek(extractIsoDate(item.startsAt)))),
    ).sort((a, b) => a - b)

    results.push({
      id: enrollmentKey,
      classId: String(first.classId),
      classStatus: first.classStatus,
      className: first.className,
      sportName: first.sportName,
      coachName: first.coachName,
      roomName: first.roomName,
      scheduleRuleLabel: formatDaysLabel(uniqueDays, startTime, endTime),
      startDateIso,
      pricePaidVnd: first.recognizedAmount ?? 0,
      hasStarted: !first.canCancel,
      refundDeadline: first.refundDeadline,
      status: 'Enrolled',
    })
  }

  return results
}

export function mapPendingOrderDtoToUi(dto: BackendMemberPendingOrderDto): PaymentOrder {
  const upperType = dto.orderType.toUpperCase()
  const orderType = upperType.includes('MEMBERSHIP')
    ? ORDER_TYPE.Membership
    : upperType.includes('TRANSFER') || upperType.includes('DIFF')
      ? ORDER_TYPE.ClassTransferDiff
      : ORDER_TYPE.ClassEnrollment

  return {
    id: String(dto.orderId),
    enrollmentId: dto.enrollmentId?.toString(),
    orderCode: dto.orderCode,
    transferContent: dto.orderCode,
    orderType,
    itemId: '',
    itemName: dto.targetName || dto.orderCode,
    itemSubtitle: 'Đơn chờ thanh toán VietQR',
    amountVnd: dto.amount,
    status: ORDER_STATUS.Pending,
    bankName: 'MB Bank',
    bankAccountNumber: '0888 6868 9999',
    bankAccountName: 'KINETRA SPORTS CENTER',
    createdAtIso: new Date().toISOString(),
    expiresAtMs: new Date(dto.expiresAt).getTime(),
  }
}

/* --- REST API Functions --- */

/** UC19 (P02) — GET /api/public/classes (AllowAnonymous) */
export function getPublicClassesApi(
  query: PublicClassesQuery = {},
  signal?: AbortSignal,
): Promise<PagedResult<BackendPublicClassDto>> {
  return httpRequest<PagedResult<BackendPublicClassDto>>('/api/public/classes', {
    method: 'GET',
    auth: false,
    query: {
      sportId: query.sportId,
      courseId: query.courseId,
      level: query.level,
      fromDate: query.fromDate,
      toDate: query.toDate,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    },
    signal,
  })
}

/** UC19 (P03) — GET /api/public/classes/{id} (AllowAnonymous) */
export function getPublicClassDetailApi(
  classId: number | string,
  signal?: AbortSignal,
): Promise<BackendPublicClassDto> {
  return httpRequest<BackendPublicClassDto>(
    `/api/public/classes/${encodeURIComponent(String(classId))}`,
    {
      method: 'GET',
      auth: false,
      signal,
    },
  )
}

/** M01 — GET /api/members/me/dashboard (Authorize: MEMBER) */
export function getMemberDashboardApi(
  signal?: AbortSignal,
): Promise<BackendMemberDashboardResponse> {
  return httpRequest<BackendMemberDashboardResponse>('/api/members/me/dashboard', {
    method: 'GET',
    auth: true,
    signal,
  })
}

/** UC29 (M07) — GET /api/members/me/schedule (Authorize: MEMBER) */
export function getMemberScheduleApi(
  query: { fromDate?: string; toDate?: string } = {},
  signal?: AbortSignal,
): Promise<BackendMemberScheduleResponse> {
  return httpRequest<BackendMemberScheduleResponse>('/api/members/me/schedule', {
    method: 'GET',
    auth: true,
    query,
    signal,
  })
}

/** UC27 (P03) — POST /api/enrollments (Authorize) */
export function createEnrollmentApi(
  payload: CreateEnrollmentRequest,
  signal?: AbortSignal,
): Promise<BackendEnrollmentResultDto> {
  return httpRequest<BackendEnrollmentResultDto>('/api/enrollments', {
    method: 'POST',
    auth: true,
    body: {
      classId: Number(payload.classId),
      memberId: payload.memberId,
      paymentMethod: payload.paymentMethod ?? (payload.memberId == null ? 'VIETQR' : undefined),
    },
    signal,
  })
}

/** UC28 (M07) — POST /api/enrollments/{id}/cancel (Authorize) */
export function cancelEnrollmentApi(
  enrollmentId: number | string,
  reason?: string,
  signal?: AbortSignal,
): Promise<BackendEnrollmentResultDto> {
  return httpRequest<BackendEnrollmentResultDto>(
    `/api/enrollments/${encodeURIComponent(String(enrollmentId))}/cancel`,
    {
      method: 'POST',
      auth: true,
      body: reason ? { reason } : {},
      signal,
    },
  )
}

/** UC33 (M10) — POST /api/enrollments/{id}/cancelled-class-choice (Authorize: MEMBER) */
export function submitCancelledClassChoiceApi(
  enrollmentId: number | string,
  payload: SubmitCancelledClassChoiceRequest,
  signal?: AbortSignal,
): Promise<BackendEnrollmentResultDto> {
  return httpRequest<BackendEnrollmentResultDto>(
    `/api/enrollments/${encodeURIComponent(String(enrollmentId))}/cancelled-class-choice`,
    {
      method: 'POST',
      auth: true,
      body: {
        choice: payload.choice,
        targetClassId:
          payload.targetClassId !== undefined ? Number(payload.targetClassId) : undefined,
      },
      signal,
    },
  )
}
