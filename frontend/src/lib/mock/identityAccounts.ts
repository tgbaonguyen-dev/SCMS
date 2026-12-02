import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'

export interface MockAccountRecord {
  id: string
  memberCode?: string
  fullName: string
  email: string
  phone?: string
  password: string
  role: UserRole
  status: 'Active' | 'Locked' | 'Unactivated'
  mustChangePassword?: boolean
  dateOfBirth?: string
  gender?: 'MALE' | 'FEMALE' | 'OTHER'
}

const sampleMembers: MockAccountRecord[] = []
const sampleNames = ['Phạm Minh Đức', 'Lê Ngọc Anh', 'Vũ Thu Trang', 'Đỗ Quốc Huy']
for (let index = 0; index < 23; index += 1) {
  sampleMembers.push({
    id: `mock-member-list-${index}`, fullName: sampleNames[index % sampleNames.length],
    memberCode: `M001${String(index).padStart(3, '0')}`, email: `member${index + 1}@example.com`,
    dateOfBirth: '2001-06-16', gender: 'OTHER',
    role: USER_ROLE.Member, password: '', status: index % 8 === 0 ? 'Unactivated' : 'Active',
  })
}

export const mockAccounts: MockAccountRecord[] = [
  {
    id: 'mock-member-001',
    dateOfBirth: '2001-06-16',
    gender: 'OTHER',
    memberCode: 'M000123',
    fullName: 'Nguyễn Minh Khôi',
    email: 'khoi.nguyen@example.com',
    phone: '0912345678',
    password: 'Matkhau2026',
    role: USER_ROLE.Member,
    status: 'Active',
  },
  {
    id: 'mock-coach-001',
    fullName: 'Trần Đức Anh',
    email: 'anh.tran@kinetra.vn',
    phone: '0988888888',
    password: 'Tamthoi2026',
    role: USER_ROLE.Coach,
    status: 'Active',
    mustChangePassword: true,
  },
  {
    id: 'mock-manager-001',
    fullName: 'Quản lý Kinetra',
    email: 'manager@kinetra.local',
    password: 'Matkhau2026',
    role: USER_ROLE.Manager,
    status: 'Active',
  },
  {
    id: 'mock-receptionist-001',
    fullName: 'Nguyễn Thanh Hà',
    email: 'reception@kinetra.local',
    password: 'Matkhau2026',
    role: USER_ROLE.Receptionist,
    status: 'Active',
  },
  {
    id: 'mock-member-locked',
    dateOfBirth: '2000-01-15',
    gender: 'MALE',
    memberCode: 'M000199',
    fullName: 'Trần Quốc Bảo',
    email: 'bao.tran@example.com',
    phone: '0976112940',
    password: 'Matkhau2026',
    role: USER_ROLE.Member,
    status: 'Locked',
  },
  {
    id: 'mock-member-unactivated',
    dateOfBirth: '2002-04-08',
    gender: 'FEMALE',
    memberCode: 'M000245',
    fullName: 'Lê Thảo Vy',
    email: 'vy.le@example.com',
    phone: '0901234567',
    password: '',
    role: USER_ROLE.Member,
    status: 'Unactivated',
  },
  ...sampleMembers,
]

// The dev middleware owns this registry. Browser storage holds a token per tab.
const tokens = new Map<string, { id: string; expiresAt: string }>()

export function issueMockToken(id: string) {
  const accessToken = crypto.randomUUID()
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
  tokens.set(accessToken, { id, expiresAt })
  return { accessToken, expiresAt }
}

export function revokeMockToken(token: string) {
  tokens.delete(token)
}

export function revokeMockSessions(id: string, except?: string) {
  for (const [token, session] of tokens) {
    if (session.id === id && token !== except) tokens.delete(token)
  }
}

export function lookupMockSession(token: string) {
  const session = tokens.get(token)
  if (!session) return null
  if (Date.parse(session.expiresAt) <= Date.now()) {
    revokeMockToken(token)
    return null
  }
  const account = mockAccounts.find((item) => item.id === session.id && item.status === 'Active')
  return account ? { account, expiresAt: session.expiresAt } : null
}
