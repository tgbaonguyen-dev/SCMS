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
  roleCode: StaffRoleCode | ''
  status: string
  search: string
  page: number
}

export interface CreateStaffRequest {
  email: string
  fullName: string
  phone?: string
  roleCode: StaffRoleCode
}

interface TemporaryPasswordResponse {
  temporaryPassword: string
}

export function listManagedStaff(filters: StaffFilters, signal?: AbortSignal) {
  return httpRequest<PagedResult<unknown>>(
    '/api/staff', { query: { ...filters, pageSize: MANAGEMENT_PAGE_SIZE }, signal },
  )
}

export function createManagedStaff(body: CreateStaffRequest) {
  return httpRequest<TemporaryPasswordResponse>('/api/staff', { method: 'POST', body })
}

export function resetManagedStaffPassword(staffId: number) {
  return httpRequest<TemporaryPasswordResponse>(
    `${managementRecordPath('/api/staff', staffId)}/reset-password`, { method: 'POST' },
  )
}

export function lockManagedStaff(staffId: number, reason: string) {
  return httpRequest<unknown>(`${managementRecordPath('/api/staff', staffId)}/lock`, {
    method: 'POST', body: { reason },
  })
}

export function unlockManagedStaff(staffId: number, reason?: string) {
  return httpRequest<unknown>(`${managementRecordPath('/api/staff', staffId)}/unlock`, {
    method: 'POST', body: reason ? { reason } : {},
  })
}
