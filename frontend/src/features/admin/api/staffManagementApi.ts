import type { PagedResult } from '@/types/api.types'
import { httpRequest } from '@/lib/http/httpClient'
import {
  MANAGEMENT_PAGE_SIZE,
  managementRecordPath,
} from '@/features/management/managementQuery'

export const STAFF_ROLES = {
  COACH: 'Huấn luyện viên',
  RECEPTIONIST: 'Lễ tân',
  MANAGER: 'Quản lý',
} as const

export type StaffRoleCode = keyof typeof STAFF_ROLES

export interface StaffFilters {
  pageSize?: number
  roleCode: StaffRoleCode | ''
  status: string
  search: string
  page: number
}

export interface StaffDirectoryEntry {
  id: number
  fullName: string
  email: string
  phone?: string | null
  roleCode: StaffRoleCode
  status: string
  mustChangePassword?: boolean
  lockReason?: string | null
  sportIds: number[]
  specialty?: string | null
  assignment?: string | null
  createdAt?: string
}

export interface CreateStaffRequest {
  sportIds?: number[]
  email: string
  fullName: string
  phone?: string
  roleCode: StaffRoleCode
}

export interface UpdateStaffRequest {
  sportIds?: number[]
  fullName: string
  phone?: string
}

export interface TemporaryPasswordResponse {
  staff: StaffDirectoryEntry
  temporaryPassword: string
}

export function listManagedStaff(filters: StaffFilters, signal?: AbortSignal) {
  return httpRequest<PagedResult<StaffDirectoryEntry>>(
    '/api/staff', { query: { pageSize: MANAGEMENT_PAGE_SIZE, ...filters }, signal },
  )
}

export function createManagedStaff(body: CreateStaffRequest) {
  return httpRequest<TemporaryPasswordResponse>('/api/staff', { method: 'POST', body })
}

export function updateManagedStaff(staffId: number, body: UpdateStaffRequest) {
  return httpRequest<StaffDirectoryEntry>(managementRecordPath('/api/staff', staffId), {
    method: 'PUT', body,
  })
}

export function resetManagedStaffPassword(staffId: number) {
  return httpRequest<TemporaryPasswordResponse>(
    `${managementRecordPath('/api/staff', staffId)}/reset-password`, { method: 'POST' },
  )
}

export function lockManagedStaff(staffId: number, reason: string) {
  return httpRequest<StaffDirectoryEntry>(`${managementRecordPath('/api/staff', staffId)}/lock`, {
    method: 'POST', body: { reason },
  })
}

export function unlockManagedStaff(staffId: number, reason?: string) {
  return httpRequest<StaffDirectoryEntry>(`${managementRecordPath('/api/staff', staffId)}/unlock`, {
    method: 'POST', body: reason ? { reason } : {},
  })
}
