import { USER_ROLE } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/http/httpClient'
import { mockAccounts, revokeMockSessions, type MockAccountRecord } from '@/lib/mock/identityAccounts'
import { requireMockOperator } from '@/lib/mock/identityAccess'
import { matchesSearch, paginateMock } from '@/lib/mock/identityList'
import { normalizeEmail } from '@/lib/validation/common'
import { normalizePhoneNumber } from '@/lib/validation/phone'
import type { StaffInput, StaffPage, StaffQuery, StaffRole, StaffRow, UpcomingSession } from '../types/staff'

const roles = { COACH: USER_ROLE.Coach, RECEPTIONIST: USER_ROLE.Receptionist, MANAGER: USER_ROLE.Manager }
const roleCodes = Object.keys(roles) as StaffRole[]

const upcomingSessions = new Map<string, UpcomingSession[]>([
  ['mock-coach-001', [
    { id: 'mock-session-1', className: 'Boxing căn bản', startsAt: '2026-12-10T11:00:00Z', assignment: 'Phụ trách' },
    { id: 'mock-session-2', className: 'Yoga nền tảng', startsAt: '2026-12-12T10:00:00Z', assignment: 'Dạy thay' },
  ]],
])
const coachProfiles = new Map<string, { bio: string }>([['mock-coach-001', { bio: '' }]])

export class StaffScheduleConflict extends ApiError {
  readonly upcomingSessions: UpcomingSession[]

  constructor(upcomingSessions: UpcomingSession[]) {
    super({ status: 409, code: 'CONFLICT', message: 'Huấn luyện viên còn buổi chưa diễn ra.' })
    this.upcomingSessions = upcomingSessions
  }
}

export function listMockStaff(token: string, query: StaffQuery): StaffPage {
  requireMockOperator(token)
  const rows: StaffRow[] = mockAccounts.flatMap((account) => {
    const roleCode = roleCodes.find((role) => roles[role] === account.role)
    if (!roleCode) return []
    const { id, fullName, email, phone, status, mustChangePassword } = account
    return [{ id, fullName, email, phone, status, roleCode, mustChangePassword: Boolean(mustChangePassword) }]
  })
  const matching = rows.filter((row) =>
    matchesSearch(query.search, [row.fullName, row.email, row.phone]) &&
    (!query.status || query.status === row.status))
  const counts = {
    all: matching.length,
    COACH: matching.filter((row) => row.roleCode === 'COACH').length,
    RECEPTIONIST: matching.filter((row) => row.roleCode === 'RECEPTIONIST').length,
    MANAGER: matching.filter((row) => row.roleCode === 'MANAGER').length,
  }
  const filtered = matching.filter((row) => !query.roleCode || query.roleCode === row.roleCode)
  return { ...paginateMock(filtered, query.page, query.pageSize), counts }
}

function findStaff(id: string): MockAccountRecord {
  const account = mockAccounts.find((item) => item.id === id && item.role !== USER_ROLE.Member)
  if (!account) throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy nhân sự.' })
  return account
}

function issueTemporaryPassword(account: MockAccountRecord) {
  const temporaryPassword = `Kt9${crypto.randomUUID().slice(0, 12)}`
  account.password = temporaryPassword
  account.mustChangePassword = true
  revokeMockSessions(account.id)
  return { temporaryPassword }
}

export function createMockStaff(token: string, input: StaffInput) {
  requireMockOperator(token)
  const email = normalizeEmail(input.email)
  if (mockAccounts.some((item) => normalizeEmail(item.email) === email)) {
    throw new ApiError({
      status: 409, code: 'DUPLICATE_CONFLICT', message: 'Email đã được đăng ký.',
      fieldErrors: { email: ['Email đã được đăng ký.'] },
    })
  }
  const account: MockAccountRecord = {
    id: `mock-staff-${crypto.randomUUID()}`, email, fullName: input.fullName.trim(),
    phone: normalizePhoneNumber(input.phone) || undefined,
    role: roles[input.roleCode], status: 'Active', password: '',
  }
  if (input.roleCode === 'COACH') coachProfiles.set(account.id, { bio: '' })
  mockAccounts.unshift(account)
  return issueTemporaryPassword(account)
}

export function updateMockStaff(token: string, id: string, input: Pick<StaffInput, 'fullName' | 'phone'>) {
  requireMockOperator(token)
  const account = findStaff(id)
  account.fullName = input.fullName.trim()
  account.phone = normalizePhoneNumber(input.phone) || undefined
}

export function resetMockStaffPassword(token: string, id: string) {
  requireMockOperator(token)
  return issueTemporaryPassword(findStaff(id))
}

export function setMockStaffStatus(token: string, id: string, lock: boolean, reason?: string) {
  const actor = requireMockOperator(token)
  const account = findStaff(id)
  if (account.status !== (lock ? 'Active' : 'Locked')) {
    throw new ApiError({ status: 409, code: 'CONFLICT', message: 'Trạng thái nhân sự đã thay đổi.' })
  }
  if (lock) {
    const length = reason?.trim().length ?? 0
    if (length < 5 || length > 500) throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Nhập lý do từ 5 đến 500 ký tự.' })
    if (id === actor.id) throw new ApiError({ status: 400, code: 'BUSINESS_RULE_VIOLATION', message: 'Bạn không thể tự khóa tài khoản của mình.' })
    if (account.role === USER_ROLE.Manager &&
        mockAccounts.filter((item) => item.role === USER_ROLE.Manager && item.status === 'Active').length <= 1) {
      throw new ApiError({ status: 400, code: 'BUSINESS_RULE_VIOLATION', message: 'Hệ thống cần ít nhất một Quản lý hoạt động.' })
    }
    const sessions = upcomingSessions.get(id)?.filter((item) => Date.parse(item.startsAt) > Date.now())
    if (sessions?.length) throw new StaffScheduleConflict(sessions)
    revokeMockSessions(id)
  }
  account.status = lock ? 'Locked' : 'Active'
}
