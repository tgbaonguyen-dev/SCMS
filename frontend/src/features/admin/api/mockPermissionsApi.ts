import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/http/httpClient'
import { permissionSeed } from './permissionSeed'
import { permissionRoles, type PermissionRow } from '../types/permissions'

let matrix = structuredClone(permissionSeed)
let revision = 0

export function getMockMatrix() {
  return { rows: matrix, revision }
}

export function getMockPermissions(role: UserRole): string[] {
  const permissionRole = role === USER_ROLE.Receptionist ? 'RECEPTIONIST'
    : role === USER_ROLE.Coach ? 'COACH' : null
  if (!permissionRole) return []
  return matrix.filter((row) => row.roles[permissionRole]?.enabled).map((row) => row.code)
}

export function saveMockMatrix(draft: PermissionRow[], expected: unknown) {
  if (revision !== expected) {
    throw new ApiError({ status: 409, code: 'CONFLICT', message: 'Phân quyền đã thay đổi. Hãy tải lại bảng quyền.' })
  }
  if (!Array.isArray(draft)) {
    throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Bảng quyền không hợp lệ.' })
  }
  const next = matrix.map((row) => {
    const roles = { ...row.roles }
    for (const role of permissionRoles) {
      const cell = roles[role]
      if (!cell) continue
      const enabled = draft.find((item) => item.id === row.id)?.roles?.[role]?.enabled
      if (typeof enabled !== 'boolean') {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Bảng quyền thiếu trạng thái.' })
      }
      roles[role] = { ...cell, enabled: cell.isCore || enabled }
    }
    return { ...row, roles }
  })
  for (const role of permissionRoles) {
    for (const row of next) {
      if (row.roles[role]?.enabled && row.parentId !== null &&
          !next.find((parent) => parent.id === row.parentId)?.roles[role]?.enabled) {
        throw new ApiError({ status: 400, code: 'BUSINESS_RULE_VIOLATION', message: 'Cần bật quyền cha trước.' })
      }
    }
  }
  matrix = next
  revision += 1
  return getMockMatrix()
}
