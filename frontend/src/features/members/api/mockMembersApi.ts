import { USER_ROLE } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/http/httpClient'
import { mockAccounts, revokeMockSessions, type MockAccountRecord } from '@/lib/mock/identityAccounts'
import { requireMockOperator } from '@/lib/mock/identityAccess'
import { matchesSearch, paginateMock } from '@/lib/mock/identityList'
import { normalizePhoneNumber } from '@/lib/validation/phone'
import { validateMemberProfile } from '../schemas/memberProfile'
import { INITIAL_OPEN_CLASSES } from '@/lib/mock/memberPortalSeed'
import { getPortalState } from '@/lib/mock/portalState'
import { type MemberDetail, type MemberProfileInput, type MemberQuery, type MemberRow, type MemberPage } from '../types/members'

export const mockClassOptions = INITIAL_OPEN_CLASSES.map((item) => ({ id: item.id, label: item.name }))

type LocalProfile = Pick<MemberProfileInput, 'avatarUrl' | 'trainingGoal' | 'emergencyContactName' | 'emergencyContactPhone'>
const profiles = new Map<string, LocalProfile>()
const sampleMeasurement = { measuredOn: '2026-12-01', weightKg: 68, heightCm: 171 }
const sampleHealth = [{ label: 'Chấn thương xương khớp', answer: true }]

function membershipStatus(status: string): MemberRow['membershipStatus'] {
  if (status === 'Active') return 'ACTIVE'
  if (status === 'Upcoming') return 'PENDING_START'
  if (status === 'Expired') return 'EXPIRED'
  return 'NONE'
}

function memberRow(account: MockAccountRecord, showHealth: boolean): MemberRow {
  const state = getPortalState(account.id)
  const history = ['Active', 'Upcoming', 'Expired'].map((status) =>
    state.membershipHistory.find((item) => item.status === status)).find(Boolean)
  const row: MemberRow = {
    id: account.id, memberCode: account.memberCode ?? '—', fullName: account.fullName,
    email: account.email, phone: account.phone, status: account.status,
    membershipStatus: membershipStatus(history?.status ?? ''), expiresOn: history?.endDateIso,
    classIds: state.enrollments.filter((item) => item.status === 'Enrolled').map((item) => item.classId),
  }
  if (showHealth) {
    row.healthSummary = account.id === 'mock-member-001'
      ? { answered: sampleHealth.length, bmi: sampleMeasurement.weightKg / (sampleMeasurement.heightCm / 100) ** 2 }
      : { answered: 0 }
  }
  return row
}

export function listMockMembers(token: string, query: MemberQuery): MemberPage {
  const manager = requireMockOperator(token, 'member.view').role === USER_ROLE.Manager
  const rows = mockAccounts.filter((account) => account.role === USER_ROLE.Member)
    .map((account) => memberRow(account, manager))
    .filter((row) =>
      matchesSearch(query.search, [row.fullName, row.email, row.phone, row.memberCode]) &&
      (!query.status || query.status === row.status) &&
      (!query.classId || row.classIds.includes(query.classId)))
  const counts: MemberPage['counts'] = {
    all: rows.length, active: rows.filter((row) => row.membershipStatus === 'ACTIVE').length,
    expired: rows.filter((row) => row.membershipStatus === 'EXPIRED').length,
  }
  if (manager) counts.undeclared = rows.filter((row) => !row.healthSummary?.answered).length
  const filtered = rows.filter((row) =>
    (!query.membershipStatus || query.membershipStatus === row.membershipStatus) &&
    (!manager || query.health !== 'undeclared' || !row.healthSummary?.answered))
  return { ...paginateMock(filtered, query.page, query.pageSize), counts }
}

function findMember(id: string) {
  const account = mockAccounts.find((item) => item.id === id && item.role === USER_ROLE.Member)
  if (!account) throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy thành viên.' })
  return account
}

export function getMockMember(token: string, id: string): MemberDetail {
  const actor = requireMockOperator(token, 'member.view')
  const account = findMember(id)
  const manager = actor.role === USER_ROLE.Manager
  const row = memberRow(account, manager)
  const state = getPortalState(id)
  const isSample = id === 'mock-member-001'
  const profile = profiles.get(id)
  const detail: MemberDetail = {
    ...row,
    dateOfBirth: account.dateOfBirth ?? '', gender: account.gender ?? '',
    avatarUrl: profile?.avatarUrl ?? '', trainingGoal: profile?.trainingGoal ?? '',
    emergencyContactName: profile?.emergencyContactName ?? '',
    emergencyContactPhone: profile?.emergencyContactPhone ?? '',
    classes: state.enrollments.filter((item) => item.status === 'Enrolled').map((item) => item.className),
    memberships: state.membershipHistory.filter((item) => membershipStatus(item.status) !== 'NONE')
      .map((item) => ({ label: item.title, status: membershipStatus(item.status), expiresOn: item.endDateIso })),
    orders: state.orders.map((item) => ({ code: item.orderCode, description: item.itemName })),
    checkIns: isSample ? ['2026-12-01', '2026-11-26'] : [],
  }
  if (manager) {
    detail.injuryNotes = isSample ? 'Từng đau đầu gối khi chạy.' : undefined
    detail.healthDeclaration = isSample ? sampleHealth : []
    detail.measurements = isSample ? [sampleMeasurement] : []
  }
  return detail
}

export function updateMockMember(token: string, id: string, input: MemberProfileInput) {
  requireMockOperator(token, 'member.edit')
  const account = findMember(id)
  const violations = validateMemberProfile(input)
  if (Object.keys(violations).length) {
    throw new ApiError({
      status: 400, code: 'VALIDATION_ERROR', message: 'Kiểm tra lại thông tin hồ sơ.',
      fieldErrors: Object.fromEntries(Object.entries(violations).map(([key, value]) => [key, [value]])),
    })
  }
  account.fullName = input.fullName.trim()
  account.phone = normalizePhoneNumber(input.phone) || undefined
  account.dateOfBirth = input.dateOfBirth
  account.gender = input.gender || undefined
  profiles.set(id, {
    avatarUrl: input.avatarUrl, trainingGoal: input.trainingGoal.trim(),
    emergencyContactName: input.emergencyContactName.trim(),
    emergencyContactPhone: normalizePhoneNumber(input.emergencyContactPhone),
  })
}

export function setMockMemberStatus(token: string, id: string, lock: boolean, reason: string) {
  requireMockOperator(token, 'member.lock')
  const account = findMember(id)
  if (reason.trim().length < 5 || reason.trim().length > 500) {
    throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'Nhập lý do từ 5 đến 500 ký tự.' })
  }
  if (account.status !== (lock ? 'Active' : 'Locked')) {
    throw new ApiError({ status: 409, code: 'CONFLICT', message: 'Trạng thái tài khoản đã thay đổi.' })
  }
  account.status = lock ? 'Locked' : 'Active'
  if (lock) revokeMockSessions(id)
}
