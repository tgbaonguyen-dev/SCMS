import { USER_ROLE, type AuthUser } from './auth.types'

export function canManageMember(user: AuthUser, permission: string) {
  return user.role === USER_ROLE.Manager ||
    (user.role === USER_ROLE.Receptionist && user.permissions.includes(permission))
}
