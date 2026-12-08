import type { PagedResult } from '@/types/api.types'
import { httpRequest } from '@/lib/http/httpClient'
import {
  MANAGEMENT_PAGE_SIZE,
  managementRecordPath,
} from '@/features/management/managementQuery'

export interface MemberFilters {
  search: string
  membershipStatus: string
  classId?: number
  status: string
  page: number
}

export interface MemberUpdateRequest {
  fullName: string
  dateOfBirth?: string
  gender?: string
  phone?: string
  emergencyContactName?: string
  emergencyContactPhone?: string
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
  return httpRequest<unknown>(managementRecordPath('/api/members', memberId), { signal })
}

export function updateManagedMember(memberId: number, body: MemberUpdateRequest) {
  return httpRequest<unknown>(managementRecordPath('/api/members', memberId), {
    method: 'PUT', body,
  })
}

export function lockManagedMember(memberId: number, reason: string) {
  return httpRequest<unknown>(`${managementRecordPath('/api/members', memberId)}/lock`, {
    method: 'POST', body: { reason },
  })
}

export function unlockManagedMember(memberId: number, reason?: string) {
  return httpRequest<unknown>(`${managementRecordPath('/api/members', memberId)}/unlock`, {
    method: 'POST', body: reason ? { reason } : {},
  })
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
