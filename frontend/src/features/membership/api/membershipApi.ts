import { env } from '@/config/env'
import { httpRequest } from '@/lib/http/httpClient'
import {
  MEMBERSHIP_STATUS,
  type MembershipCheckoutPreview,
  type MembershipHistoryItem,
  type MembershipPlan,
  type MembershipStatus,
} from '../types/membership.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Membership) --- */

/** Matches PublicMembershipPlanDto & MembershipPlanDto */
export interface BackendMembershipPlanDto {
  id: number
  name: string
  durationDays: number
  price: number
  description?: string | null
  isActive?: boolean
}

/** Matches MembershipItemDto */
export interface BackendMembershipRecordDto {
  id: number
  planId: number
  planName: string
  durationDays: number
  startDate: string
  endDate: string
  price: number
  status: string
}

/** Matches MemberMembershipsResponse */
export interface BackendMyMembershipsResponse {
  activeMembership?: BackendMembershipRecordDto | null
  queuedMemberships?: BackendMembershipRecordDto[]
  history?: BackendMembershipRecordDto[]
}

/** Matches PreviewMembershipRequest */
export interface BackendMembershipPreviewRequest {
  memberId?: number
  planId: number
}

/** Matches MembershipPreviewDto */
export interface BackendMembershipPreviewResponse {
  startDate: string
  endDate: string
  price: number
  totalRemainingDays: number
  exceeds180DayCap: boolean
}

/** Matches PurchaseMembershipRequest */
export interface BackendMembershipPurchaseRequest {
  memberId?: number
  planId: number
  paymentMethod?: 'VIETQR' | 'CASH'
}

/** Matches PurchaseMembershipResultDto */
export interface BackendMembershipPurchaseResponse {
  membershipId: number
  orderId: number
  orderCode: string
  amount: number
  startDate: string
  endDate: string
  expiresAt: string
  status: string
}

/**
 * Real mode is preview-only until the backend returns a payable VietQR (SCMS-49): an unpaid
 * PENDING order blocks every later purchase of that member. No environment variable overrides
 * this; mock payment settings do not affect it. The fully mocked API keeps its purchase flow.
 */
export const isMembershipPurchaseAvailable = env.useMockApi

/** Calendar date in Vietnam (yyyy-mm-dd), the clock the backend uses for membership periods. */
export function todayInVietnamIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
}

/**
 * dd/mm/yyyy for a date-only value (yyyy-mm-dd). It is a Vietnam calendar date, so it is not
 * parsed as an instant, which would show the previous day west of UTC.
 */
export function formatMembershipDate(isoDate: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate)
  return parts ? `${parts[3]}/${parts[2]}/${parts[1]}` : isoDate
}

/* --- Mappers (Backend DTO -> UI Domain Model) --- */

// The backend lifecycle is PENDING_PAYMENT, PENDING_START, ACTIVE, EXPIRED, CANCELLED.
// Any other value is shown as unknown and is not treated as a queued plan.
function normalizeMembershipStatus(status: string): MembershipHistoryItem['status'] {
  const known: Record<string, MembershipStatus> = {
    ACTIVE: MEMBERSHIP_STATUS.Active,
    PENDING_START: MEMBERSHIP_STATUS.Upcoming,
    PENDING_PAYMENT: MEMBERSHIP_STATUS.PendingPayment,
    EXPIRED: MEMBERSHIP_STATUS.Expired,
    CANCELLED: MEMBERSHIP_STATUS.Cancelled,
  }
  return known[status.trim().toUpperCase()] ?? 'Unknown'
}

export function mapPlanDtoToUi(dto: BackendMembershipPlanDto): MembershipPlan {
  return {
    id: String(dto.id),
    name: dto.name,
    durationDays: dto.durationDays,
    priceVnd: dto.price,
    description: dto.description ?? 'Tự tập không giới hạn tại trung tâm Kinetra.',
    isSelling: dto.isActive !== false,
    badge:
      dto.durationDays === 90
        ? 'Phổ biến nhất'
        : dto.durationDays >= 180
          ? 'Tiết kiệm nhất'
          : undefined,
  }
}

export function mapMembershipRecordDtoToHistoryItem(
  dto: BackendMembershipRecordDto,
): MembershipHistoryItem {
  return {
    id: String(dto.id),
    title: dto.planName,
    periodLabel:
      dto.startDate && dto.endDate
        ? `${formatMembershipDate(dto.startDate)} – ${formatMembershipDate(dto.endDate)}`
        : '',
    amountVnd: dto.price ?? 0,
    // The membership DTO does not carry a payment method.
    paymentNote: '',
    status: normalizeMembershipStatus(dto.status),
    startDateIso: dto.startDate,
    endDateIso: dto.endDate,
  }
}

export function mapMyMembershipsToHistory(
  response: BackendMyMembershipsResponse,
): MembershipHistoryItem[] {
  const merged: BackendMembershipRecordDto[] = []
  const seen = new Set<string>()
  const pushUnique = (item?: BackendMembershipRecordDto | null) => {
    if (!item) return
    const key = String(item.id)
    if (seen.has(key)) return
    seen.add(key)
    merged.push(item)
  }

  pushUnique(response.activeMembership)
  for (const queued of response.queuedMemberships ?? []) pushUnique(queued)
  for (const hist of response.history ?? []) pushUnique(hist)

  return merged.map(mapMembershipRecordDtoToHistoryItem)
}

export function mapMembershipPreviewDtoToUi(
  plan: MembershipPlan,
  dto: BackendMembershipPreviewResponse,
  hasActiveOrQueued: boolean,
): MembershipCheckoutPreview {
  return {
    // The preview price is the one the server will charge; the listed plan may be older.
    plan: { ...plan, priceVnd: dto.price },
    statusAfterPayment: hasActiveOrQueued ? 'Upcoming' : 'Active',
    startDateIso: dto.startDate,
    endDateIso: dto.endDate,
    totalRemainingDaysAfter: dto.totalRemainingDays,
    capDays: 180,
    exceedsCap: dto.exceeds180DayCap,
    maxAllowedDays: Math.max(0, 180 - Math.max(0, dto.totalRemainingDays - plan.durationDays)),
  }
}

/* --- REST API Functions --- */

/** UC19 (P04) — GET /api/public/membership-plans (AllowAnonymous) */
export function getPublicMembershipPlansApi(
  signal?: AbortSignal,
): Promise<BackendMembershipPlanDto[]> {
  return httpRequest<BackendMembershipPlanDto[]>('/api/public/membership-plans', {
    method: 'GET',
    auth: false,
    signal,
  })
}

/** UC15 (M04) — GET /api/memberships/me (Authorize: MEMBER) */
export function getMyMembershipsApi(
  signal?: AbortSignal,
): Promise<BackendMyMembershipsResponse> {
  return httpRequest<BackendMyMembershipsResponse>('/api/memberships/me', {
    method: 'GET',
    auth: true,
    signal,
  })
}

/** UC15 (M05) — POST /api/memberships/preview (Authorize) */
export function previewMembershipCheckoutApi(
  payload: BackendMembershipPreviewRequest,
  signal?: AbortSignal,
): Promise<BackendMembershipPreviewResponse> {
  return httpRequest<BackendMembershipPreviewResponse>('/api/memberships/preview', {
    method: 'POST',
    body: {
      memberId: payload.memberId,
      planId: Number(payload.planId),
    },
    auth: true,
    signal,
  })
}

/** UC15 (M05) — POST /api/memberships/purchase (Authorize) */
export function purchaseMembershipApi(
  payload: BackendMembershipPurchaseRequest,
  signal?: AbortSignal,
): Promise<BackendMembershipPurchaseResponse> {
  return httpRequest<BackendMembershipPurchaseResponse>('/api/memberships/purchase', {
    method: 'POST',
    body: {
      memberId: payload.memberId,
      planId: Number(payload.planId),
      paymentMethod: payload.paymentMethod ?? 'VIETQR',
    },
    auth: true,
    signal,
  })
}
