import * as auth from '@/features/auth/api/mockAuthApi'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import * as staff from '@/features/admin/api/mockStaffApi'
import { getMockMatrix, saveMockMatrix } from '@/features/admin/api/mockPermissionsApi'
import * as members from '@/features/members/api/mockMembersApi'
import { ApiError } from '@/lib/http/httpClient'
import { requireMockOperator, requireMockSession } from './identityAccess'
import { getPortalData, setPortalState, type PortalState } from './portalState'

export function dispatch(operation: string, body: Record<string, unknown>, token: string) {
  switch (operation) {
    case 'auth/login': return auth.mockLoginApi(body as unknown as Parameters<typeof auth.mockLoginApi>[0])
    case 'auth/logout': return auth.mockLogoutApi(token)
    case 'auth/demo': return auth.mockDemoSession()
    case 'auth/session': return auth.mockSession(token)
    case 'auth/send-otp': return auth.mockSendOtpApi(body as unknown as Parameters<typeof auth.mockSendOtpApi>[0])
    case 'auth/verify-otp': return auth.mockVerifyOtpApi(body as unknown as Parameters<typeof auth.mockVerifyOtpApi>[0])
    case 'auth/register': return auth.mockCompleteRegisterApi(body as unknown as Parameters<typeof auth.mockCompleteRegisterApi>[0])
    case 'auth/activate': return auth.mockCompleteActivateApi(body as unknown as Parameters<typeof auth.mockCompleteActivateApi>[0])
    case 'auth/reset': return auth.mockResetPasswordApi(body as unknown as Parameters<typeof auth.mockResetPasswordApi>[0])
    case 'auth/change': return auth.mockChangePasswordApi(token, body as unknown as Parameters<typeof auth.mockChangePasswordApi>[1])
    case 'members/classes': {
      requireMockOperator(token, 'member.view')
      return members.mockClassOptions
    }
    case 'members/list': return members.listMockMembers(token, body as unknown as Parameters<typeof members.listMockMembers>[1])
    case 'members/get': return members.getMockMember(token, String(body.id))
    case 'members/update': return members.updateMockMember(token, String(body.id), body.input as Parameters<typeof members.updateMockMember>[2])
    case 'members/status': return members.setMockMemberStatus(token, String(body.id), body.lock === true, String(body.reason ?? ''))
    case 'staff/list': return staff.listMockStaff(token, body as unknown as Parameters<typeof staff.listMockStaff>[1])
    case 'staff/create': return staff.createMockStaff(token, body as unknown as Parameters<typeof staff.createMockStaff>[1])
    case 'staff/update': return staff.updateMockStaff(token, String(body.id), body.input as Parameters<typeof staff.updateMockStaff>[2])
    case 'staff/reset': return staff.resetMockStaffPassword(token, String(body.id))
    case 'staff/status': return staff.setMockStaffStatus(token, String(body.id), body.lock === true, String(body.reason ?? ''))
    case 'permissions/get':
      requireMockOperator(token)
      return getMockMatrix()
    case 'permissions/save':
      requireMockOperator(token)
      return saveMockMatrix(body.rows as Parameters<typeof saveMockMatrix>[0], body.expected)
    case 'portal/get': {
      const actor = token ? requireMockSession(token).account : null
      return getPortalData(actor?.role === USER_ROLE.Member ? actor.id : undefined)
    }
    case 'portal/save': {
      const { account } = requireMockSession(token)
      if (account.role !== USER_ROLE.Member || account.mustChangePassword) {
        throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Không có quyền cập nhật dữ liệu học viên.' })
      }
      return setPortalState(account.id, body.state as PortalState, body.expected)
    }
    default: throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy thao tác mô phỏng.' })
  }
}
