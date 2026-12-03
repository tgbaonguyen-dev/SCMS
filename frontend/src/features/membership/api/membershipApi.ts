import { httpRequest } from '@/lib/http/httpClient'
import { formatDateVn } from '@/utils/date'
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

/* --- Mappers (Backend DTO -> UI Domain Model) --- */

function normalizeMembershipStatus(status: string): MembershipStatus | 'Adjusted' {
  const upper = status.trim().toUpperCase()
  if (upper === 'ACTIVE') return MEMBERSHIP_STATUS.Active
  if (
    upper === 'PENDING_START' ||
    upper === 'PENDING_PAYMENT' ||
    upper === 'QUEUED' ||
    upper === 'UPCOMING'
  ) {
    return MEMBERSHIP_STATUS.Upcoming
  }
  if (upper === 'ADJUSTED') return 'Adjusted'
  if (upper === 'CANCELLED' || upper === 'VOIDED') return MEMBERSHIP_STATUS.Cancelled
  return MEMBERSHIP_STATUS.Expired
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
  const upper = dto.status.trim().toUpperCase()
  return {
    id: String(dto.id),
    title: dto.planName,
    periodLabel:
      dto.startDate && dto.endDate
        ? `${formatDateVn(dto.startDate)} – ${formatDateVn(dto.endDate)}`
        : '',
    amountVnd: dto.price ?? 0,
    paymentNote: upper === 'PENDING_PAYMENT' ? 'Chờ thanh toán VietQR' : 'VietQR',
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
    plan,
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
