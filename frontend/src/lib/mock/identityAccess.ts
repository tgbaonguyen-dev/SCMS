import { getMockPermissions } from '@/features/admin/api/mockPermissionsApi'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/http/httpClient'
import { lookupMockSession } from './identityAccounts'

export function requireMockSession(token: string) {
  const session = lookupMockSession(token)
  if (!session) throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'Phiên đã hết hạn. Vui lòng đăng nhập lại.' })
  return session
}

export function requireMockOperator(token: string, permission?: string) {
  const { account } = requireMockSession(token)
  if (account.mustChangePassword || (account.role !== USER_ROLE.Manager && (
    account.role !== USER_ROLE.Receptionist || !permission || !getMockPermissions(account.role).includes(permission)
  ))) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Bạn không có quyền thực hiện thao tác này.' })
  }
  return account
}
