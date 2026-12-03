import { httpRequest } from '@/lib/http/httpClient'

export type EditableRoleCode = 'COACH' | 'RECEPTIONIST'

export function getRolePermissionMatrix(signal?: AbortSignal) {
  return httpRequest<unknown>('/api/permissions/matrix', { signal })
}

export function saveRolePermissions(roleCode: EditableRoleCode, enabledPermissionCodes: string[]) {
  return httpRequest<unknown>(`/api/permissions/roles/${roleCode}`, {
    method: 'PUT', body: { enabledPermissionCodes },
  })
}

export function resetRolePermissions(roleCode: EditableRoleCode) {
  return httpRequest<unknown>(`/api/permissions/roles/${roleCode}/reset-defaults`, {
    method: 'POST',
  })
}
