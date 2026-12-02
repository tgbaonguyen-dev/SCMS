import type { PagedResult } from '@/lib/http/pagedResult'
import type { AccountStatus } from '@/features/members/types/members'

export const staffRoleLabels = {
  COACH: 'Huấn luyện viên', RECEPTIONIST: 'Lễ tân', MANAGER: 'Quản lý',
} as const
export type StaffRole = keyof typeof staffRoleLabels

export interface StaffRow {
  id: string
  fullName: string
  email: string
  phone?: string
  roleCode: StaffRole
  status: AccountStatus
  mustChangePassword: boolean
}

export interface StaffPage extends PagedResult<StaffRow> {
  counts: Record<StaffRole | 'all', number>
}

export interface StaffQuery {
  search: string
  roleCode: string
  status: string
  page: number
  pageSize: number
}

export interface StaffInput {
  fullName: string
  email: string
  phone: string
  roleCode: StaffRole
}

export interface UpcomingSession {
  id: string
  className: string
  startsAt: string
  assignment: 'Phụ trách' | 'Dạy thay'
}
