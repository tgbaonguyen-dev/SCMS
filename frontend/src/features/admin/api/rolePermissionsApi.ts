import { httpRequest } from '@/lib/http/httpClient'

import type { PermissionRow } from '../components/rolePermissionDraft'

interface PermissionResult {
  changed: boolean
  message: string
}

export type EditableRoleCode = 'COACH' | 'RECEPTIONIST'

export function getRolePermissionMatrix(signal?: AbortSignal) {
  return httpRequest<PermissionRow[]>('/api/permissions/matrix', { signal })
}

export function saveRolePermissions(roleCode: EditableRoleCode, enabledPermissionCodes: string[]) {
  return httpRequest<PermissionResult>(`/api/permissions/roles/${roleCode}`, {
    method: 'PUT', body: { enabledPermissionCodes },
  })
}

export function resetRolePermissions(roleCode: EditableRoleCode) {
  return httpRequest<PermissionResult>(`/api/permissions/roles/${roleCode}/reset-defaults`, {
    method: 'POST',
  })
}
