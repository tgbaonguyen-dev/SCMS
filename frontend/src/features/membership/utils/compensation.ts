import { addDaysIso } from '@/utils/date'
import type { ManagedMemberDetailDto } from '@/features/members/api/memberManagementApi'
import type { MembershipChainEnd } from './membershipChain'

/**
 * What the desk knows about the membership a compensation would change, read from the server just before the
 * confirmation is shown and again just before the write.
 *
 * `chainEndIso` is the end of the LAST active or queued membership, the one the server really adds the days to. It comes
 * only from the membership preview (permission `membership.sell`); it is `null` when that read is not allowed, failed, or
 * contradicts the member's current membership. It is never guessed from the current membership.
 */
export interface CompensationSnapshot {
  membershipId: number
  status: string
  currentEndIso: string | null
  chainEndIso: string | null
}

const ADJUSTABLE_STATUSES = ['ACTIVE', 'PENDING_START']

export function isAdjustableMembership(
  detail: Pick<ManagedMemberDetailDto, 'currentMembershipId' | 'membershipStatus'>,
): boolean {
  return Boolean(detail.currentMembershipId) && ADJUSTABLE_STATUSES.includes(detail.membershipStatus)
}

/** A chain end that is older than the current membership's end contradicts it and counts as unknown. */
export function trustedChainEnd(currentEndIso: string | null, chain: MembershipChainEnd | null): string | null {
  if (!chain) return null
  return !currentEndIso || chain.endDate >= currentEndIso ? chain.endDate : null
}

export function snapshotOf(
  detail: Pick<ManagedMemberDetailDto, 'currentMembershipId' | 'membershipStatus' | 'membershipEndDate'>,
  chain: MembershipChainEnd | null,
): CompensationSnapshot | null {
  if (!isAdjustableMembership(detail)) return null
  const currentEndIso = detail.membershipEndDate?.slice(0, 10) ?? null
  return {
    membershipId: Number(detail.currentMembershipId),
    status: detail.membershipStatus,
    currentEndIso,
    chainEndIso: trustedChainEnd(currentEndIso, chain),
  }
}

export function sameSnapshot(a: CompensationSnapshot, b: CompensationSnapshot): boolean {
  return (
    a.membershipId === b.membershipId &&
    a.status === b.status &&
    a.currentEndIso === b.currentEndIso &&
    a.chainEndIso === b.chainEndIso
  )
}

/** Projected end of the chain after adding `days`, or null when the chain end is not known (nothing is invented). */
export function projectedChainEnd(snapshot: CompensationSnapshot, days: number): string | null {
  return snapshot.chainEndIso ? addDaysIso(snapshot.chainEndIso, days) : null
}
