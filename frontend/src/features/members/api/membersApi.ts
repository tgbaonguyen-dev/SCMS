import { mockRequest } from '@/lib/http/mockRequest'
import type { MemberDetail, MemberProfileInput, MemberQuery, MemberPage } from '../types/members'

// Development transport. SCMS-26 owns the production member DTOs.
export const membersApi = {
  classOptions: () => mockRequest<{ id: string; label: string }[]>('members/classes'),
  list: (query: MemberQuery) => mockRequest<MemberPage>('members/list', query),
  get: (id: string) => mockRequest<MemberDetail>('members/get', { id }),
  update: (id: string, input: MemberProfileInput) =>
    mockRequest<void>('members/update', { id, input }),
  setStatus: (id: string, lock: boolean, reason: string) =>
    mockRequest<void>('members/status', { id, lock, reason }),
}
