export const permissionRoles = ['COACH', 'RECEPTIONIST'] as const
export type PermissionRole = (typeof permissionRoles)[number]

export const permissionRoleLabels = {
  COACH: 'Huấn luyện viên',
  RECEPTIONIST: 'Lễ tân',
} satisfies Record<PermissionRole, string>

export interface PermissionCell {
  isCore: boolean
  isDefault: boolean
  enabled: boolean
}

export interface PermissionRow {
  id: number
  code: string
  name: string
  group: string
  parentId: number | null
  roles: Partial<Record<PermissionRole, PermissionCell>>
}

export function togglePermission(
  rows: PermissionRow[], id: number, role: PermissionRole, enabled: boolean,
): PermissionRow[] {
  const target = rows.find((row) => row.id === id)
  const cell = target?.roles[role]
  if (!target || !cell || cell.isCore) return rows

  let updated = rows.map((row) =>
    row.id === id ? { ...row, roles: { ...row.roles, [role]: { ...cell, enabled } } } : row,
  )
  if (enabled && target.parentId !== null) {
    updated = togglePermission(updated, target.parentId, role, true)
  }
  if (!enabled) {
    for (const child of rows.filter((row) => row.parentId === id)) {
      updated = togglePermission(updated, child.id, role, false)
    }
  }
  return updated
}
