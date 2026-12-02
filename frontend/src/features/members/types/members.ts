import type { PagedResult } from '@/lib/http/pagedResult'

export type AccountStatus = 'Active' | 'Locked' | 'Unactivated'
export const accountStatusLabels = {
  Active: 'Hoạt động',
  Locked: 'Đã khóa',
  Unactivated: 'Chưa kích hoạt',
} satisfies Record<AccountStatus, string>

export const membershipLabels = {
  ACTIVE: 'Đang hiệu lực', PENDING_START: 'Chờ hiệu lực', EXPIRED: 'Hết hạn', NONE: 'Chưa có gói',
} as const

export interface MemberRow {
  id: string
  memberCode: string
  fullName: string
  email: string
  phone?: string
  status: AccountStatus
  membershipStatus: keyof typeof membershipLabels
  expiresOn?: string
  classIds: string[]
  healthSummary?: { answered: number; bmi?: number }
}

export interface MemberPage extends PagedResult<MemberRow> {
  counts: { all: number; active: number; expired: number; undeclared?: number }
}

export interface MemberQuery {
  search: string
  status: string
  membershipStatus: string
  health: string
  classId: string
  page: number
  pageSize: number
}

export const genderLabels = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' } as const

export interface MemberProfileInput {
  fullName: string
  phone: string
  dateOfBirth: string
  gender: '' | keyof typeof genderLabels
  avatarUrl: string
  trainingGoal: string
  emergencyContactName: string
  emergencyContactPhone: string
}

export interface MemberDetail extends MemberRow, MemberProfileInputBase {
  injuryNotes?: string
  healthDeclaration?: { label: string; answer: boolean | null }[]
  measurements?: { measuredOn: string; weightKg: number; heightCm: number }[]
  classes: string[]
  memberships: { label: string; status: keyof typeof membershipLabels; expiresOn?: string }[]
  orders: { code: string; description: string }[]
  checkIns: string[]
}

type MemberProfileInputBase = Omit<MemberProfileInput, 'phone'>
