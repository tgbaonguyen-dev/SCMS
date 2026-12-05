import { managementRecordPath } from '@/features/management/managementQuery'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult, PaginationQuery } from '@/types/api.types'

export interface MembershipPlanInput {
  name: string
  price: number
  durationDays: number
  description: string | null
  isActive: boolean
}

export interface ManagedMembershipPlan extends MembershipPlanInput {
  id: number
  soldCount: number
  createdAt: string
  updatedAt: string
}

const path = '/api/membership-plans'

export function listManagedMembershipPlans(
  query: PaginationQuery & { search?: string }, signal: AbortSignal,
) {
  return httpRequest<PagedResult<ManagedMembershipPlan>>(path, {
    auth: true, query: { ...query, includeInactive: true }, signal,
  })
}

export function getManagedMembershipPlan(id: number, signal?: AbortSignal) {
  return httpRequest<ManagedMembershipPlan>(managementRecordPath(path, id), { auth: true, signal })
}

export function saveManagedMembershipPlan(input: MembershipPlanInput, id?: number) {
  return httpRequest<ManagedMembershipPlan>(id === undefined ? path : managementRecordPath(path, id), {
    auth: true, method: id === undefined ? 'POST' : 'PUT', body: input,
  })
}

export function deleteManagedMembershipPlan(id: number) {
  return httpRequest<void>(managementRecordPath(path, id), { auth: true, method: 'DELETE' })
}
