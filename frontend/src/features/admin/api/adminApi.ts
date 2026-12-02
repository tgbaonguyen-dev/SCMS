import { mockRequest } from '@/lib/http/mockRequest'
import type { StaffInput, StaffQuery, StaffPage } from '../types/staff'
import type { PermissionRow } from '../types/permissions'

interface PermissionSnapshot {
  rows: PermissionRow[]
  revision: number
}

// Development transport. Staff edit and atomic multi-role writes have no production contract yet.
export const staffApi = {
  list: (query: StaffQuery) => mockRequest<StaffPage>('staff/list', query),
  create: (input: StaffInput) => mockRequest<{ temporaryPassword: string }>('staff/create', input),
  update: (id: string, input: Pick<StaffInput, 'fullName' | 'phone'>) =>
    mockRequest<void>('staff/update', { id, input }),
  resetPassword: (id: string) => mockRequest<{ temporaryPassword: string }>('staff/reset', { id }),
  setStatus: (id: string, lock: boolean, reason?: string) =>
    mockRequest<void>('staff/status', { id, lock, reason }),
}

export const permissionsApi = {
  get: () => mockRequest<PermissionSnapshot>('permissions/get'),
  save: (rows: PermissionRow[], expected: number) =>
    mockRequest<PermissionSnapshot>('permissions/save', { rows, expected }),
}
