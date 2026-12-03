import type { EditableRoleCode } from '../api/rolePermissionsApi'

export interface PermissionCell {
  enabled: boolean
  isCore: boolean
  isDefault: boolean
}

export interface PermissionRow {
  id: number
  code: string
  name: string
  group: string
  parentId?: number | null
  roles: Partial<Record<EditableRoleCode, PermissionCell>>
}

export function togglePermission(
  rows: PermissionRow[], role: EditableRoleCode, permission: PermissionRow, enabled: boolean,
) {
  const changes = new Set<number>()
  const toggle = (row: PermissionRow) => {
    const cell = row.roles[role]
    if (!cell || (!enabled && cell.isCore) || changes.has(row.id)) return
    changes.add(row.id)

    if (enabled && row.parentId != null) {
      const parent = rows.find((item) => item.id === row.parentId)
      if (parent) toggle(parent)
    }
    if (!enabled) rows.filter((item) => item.parentId === row.id).forEach(toggle)
  }

  toggle(permission)
  return rows.map((row) => {
    const cell = row.roles[role]
    return cell && changes.has(row.id)
      ? { ...row, roles: { ...row.roles, [role]: { ...cell, enabled } } }
      : row
  })
}
