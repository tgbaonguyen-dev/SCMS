import type { PagedResult } from '@/types/api.types'
import { ApiError, httpRequest } from '@/lib/http/httpClient'
import {
  MANAGEMENT_PAGE_SIZE,
  managementRecordPath,
} from '@/features/management/managementQuery'
import { PAR_Q_QUESTIONS } from '../types/memberProfile.types'

export interface MemberFilters {
  search: string
  membershipStatus: string
  classId?: number
  status: string
  page: number
}

export interface MemberUpdateRequest {
  fullName: string
  dateOfBirth: string
  gender: string
  phone?: string
  trainingGoal?: string
  injuryNotes?: string
  emergencyContactName?: string
  emergencyContactPhone?: string
}

export interface ManagedMemberActiveClass {
  id: number
  name: string
}

export interface ManagedMemberDetailDto {
  id: number
  memberCode: string
  email: string
  fullName: string
  phone?: string | null
  status: string
  lockReason?: string | null
  dateOfBirth: string
  gender: string
  avatarUrl?: string | null
  trainingGoal?: string | null
  injuryNotes?: string | null
  healthDeclaration?: (boolean | null)[] | null
  hasHealthFlag: boolean
  healthNote?: string | null
  healthDeclaredAt?: string | null
  emergencyContactName?: string | null
  emergencyContactPhone?: string | null
  aiConsent: boolean
  membershipStatus: string
  membershipEndDate?: string | null
  currentMembershipId?: number | null
  activeClassCount: number
  activeClasses: ManagedMemberActiveClass[]
}

export interface DeskChangeEmailSendOtpResponse {
  cooldownSeconds: number
  expiresInSeconds: number
  maxAttempts: number
}

export interface MemberDirectoryItem {
  id: number
  fullName: string
  email: string
  memberCode: string
  phone?: string | null
  status: string
  membershipStatus?: string
  membershipEndDate?: string | null
  activeClassCount?: number
}

export function listManagedMembers(filters: Partial<MemberFilters>, signal?: AbortSignal) {
  return httpRequest<PagedResult<MemberDirectoryItem>>(
    '/api/members', { query: { ...filters, pageSize: MANAGEMENT_PAGE_SIZE }, signal },
  )
}

export function getManagedMember(memberId: number, signal?: AbortSignal) {
  return httpRequest<ManagedMemberDetailDto>(managementRecordPath('/api/members', memberId), { signal })
}

export async function loadManagedMemberProfile(id: number, signal: AbortSignal) {
  const dto = await getManagedMember(id, signal)
  const healthDeclaration = dto.healthDeclaration
    ? PAR_Q_QUESTIONS.map((q, index) => {
        const val = dto.healthDeclaration?.[index]
        if (val === null || val === undefined) return null
        return { question: q.question, answer: val ? 'Có' : 'Không' }
      }).filter((item): item is { question: string; answer: string } => item !== null)
    : undefined

  return {
    fullName: dto.fullName,
    dateOfBirth: dto.dateOfBirth,
    gender: dto.gender,
    phone: dto.phone ?? '',
    trainingGoal: dto.trainingGoal ?? '',
    injuryNotes: dto.injuryNotes ?? '',
    emergencyContactName: dto.emergencyContactName ?? '',
    emergencyContactPhone: dto.emergencyContactPhone ?? '',
    healthDeclaration,
  }
}

export function updateManagedMember(memberId: number, body: MemberUpdateRequest) {
  return httpRequest<ManagedMemberDetailDto>(managementRecordPath('/api/members', memberId), {
    method: 'PUT', body,
  })
}

export function lockManagedMember(memberId: number, reason: string) {
  return httpRequest<MemberDirectoryItem>(`${managementRecordPath('/api/members', memberId)}/lock`, {
    method: 'POST', body: { reason },
  })
}

export function unlockManagedMember(memberId: number, reason: string) {
  return httpRequest<MemberDirectoryItem>(`${managementRecordPath('/api/members', memberId)}/unlock`, {
    method: 'POST', body: { reason },
  })
}

export function sendDeskChangeEmailOtp(memberId: number, newEmail: string) {
  return httpRequest<DeskChangeEmailSendOtpResponse>(
    `${managementRecordPath('/api/members', memberId)}/change-email/send-otp`,
    { method: 'POST', body: { newEmail: newEmail.trim().toLowerCase() } },
  )
}

export function confirmDeskChangeEmail(memberId: number, newEmail: string, otpCode: string) {
  return httpRequest<MemberDirectoryItem>(
    `${managementRecordPath('/api/members', memberId)}/change-email/confirm`,
    { method: 'POST', body: { newEmail: newEmail.trim().toLowerCase(), otpCode: otpCode.trim() } },
  )
}

interface MemberClassOption {
  id: number
  name: string
}

async function listClassesByStatus(status: 'OPEN' | 'ONGOING', signal: AbortSignal) {
  const classes: MemberClassOption[] = []
  let page = 1
  while (true) {
    const result = await httpRequest<PagedResult<MemberClassOption>>(
      '/api/classes', { query: { status, page, pageSize: 100 }, signal },
    )
    classes.push(...result.items)
    if (result.page * result.pageSize >= result.totalCount || result.items.length === 0) {
      return classes
    }
    page = result.page + 1
  }
}

export async function listMemberClassOptions(signal: AbortSignal) {
  const results = await Promise.all([
    listClassesByStatus('OPEN', signal),
    listClassesByStatus('ONGOING', signal),
  ])
  const classes = new Map(results.flat().map((item) => [item.id, item]))
  return [...classes.values()].sort((first, second) => first.name.localeCompare(second.name, 'vi'))
}

export interface MemberCheckIn {
  memberId: number
  checkedInAt: string
  recordedByName: string
}

export interface CheckInResultDto {
  checkInId: number
  memberId: number
  memberName: string
  checkedInAt: string
  membershipStatus: string
  expiresOn?: string | null
}

/** UC15 (R01) — POST /api/check-ins (checkin.create) */
export function createCheckInApi(memberId: number, options: { force?: boolean } = {}) {
  return httpRequest<CheckInResultDto>('/api/check-ins', {
    method: 'POST',
    // `force` is sent only when the desk staff confirmed a repeat check-in; it is never set automatically.
    body: options.force ? { memberId, force: true } : { memberId },
  })
}

/**
 * The backend answers a second check-in of the same member within 30 minutes with HTTP 409 and the generic code
 * `CONFLICT` (CheckInService throws ConflictException). The code is shared by every conflict, so the message the service
 * writes is the only discriminator. A 409 that does not match (other code, other text) is NOT a duplicate check-in and
 * must be shown as a normal error, never answered with force.
 */
const DUPLICATE_CHECK_IN_MESSAGE = /đã được ghi nhận lượt vào gần đây lúc/
export function isDuplicateCheckInConflict(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status === 409 && error.code === 'CONFLICT'
    && DUPLICATE_CHECK_IN_MESSAGE.test(error.message)
}

/** Response of the adjustment: the membership the server really adjusted (the last ACTIVE / PENDING_START of the chain). */
export interface AdjustedMembershipDto {
  id: number
  planId?: number
  planName?: string
  status: string
  startDate: string
  endDate: string
}

/** UC16 (R01) — POST /api/memberships/{id}/adjust-days (membership.adjust) */
export function adjustMembershipDaysApi(
  membershipId: number,
  body: { addedDays: number; reason: string },
) {
  return httpRequest<AdjustedMembershipDto>(
    `${managementRecordPath('/api/memberships', membershipId)}/adjust-days`,
    {
      method: 'POST',
      body,
    },
  )
}

export function listMemberCheckIns(memberId: number, page: number, signal: AbortSignal) {
  managementRecordPath('/api/members', memberId)
  return httpRequest<PagedResult<MemberCheckIn>>(
    '/api/check-ins', { query: { memberId, page, pageSize: MANAGEMENT_PAGE_SIZE }, signal },
  )
}

export interface MemberBodyMeasurement {
  id: number
  memberId: number
  measuredOn: string
  weightKg: number | null
  heightCm: number | null
  bmi: number | null
  bodyFatPct: number | null
  skeletalMuscleKg: number | null
  visceralFatLevel: number | null
  bmrKcal: number | null
  waistCm: number | null
  hipCm: number | null
  waistHipRatio: number | null
  chestCm: number | null
  armCm: number | null
  thighCm: number | null
  restingHr: number | null
  bpSystolic: number | null
  bpDiastolic: number | null
  method: string | null
  note: string | null
}

export function listMemberBodyMeasurements(memberId: number, signal: AbortSignal) {
  return httpRequest<MemberBodyMeasurement[]>(
    `${managementRecordPath('/api/members', memberId)}/body-measurements`, { signal },
  )
}
