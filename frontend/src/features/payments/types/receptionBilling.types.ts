import type { PagedResult, PaginationQuery } from '@/types/api.types'

/* --- R06 & R07: Orders & Cash Collection --- */

export type ReceptionOrderStatus =
  | 'PENDING'
  | 'PAID'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'NEEDS_REVIEW'
  | 'RESOLVED'

export interface ReceptionOrderDto {
  id: number
  orderCode: string
  orderType: 'MEMBERSHIP' | 'CLASS_ENROLLMENT' | 'CLASS_TRANSFER_DIFF' | string
  memberId: number
  memberName: string
  memberCode: string
  itemName: string
  amount: number
  status: ReceptionOrderStatus
  paymentMethod?: 'VIETQR' | 'CASH' | null
  qrContent?: string | null
  accountNumber?: string | null
  accountName?: string | null
  qrCodeUrl?: string | null
  transferContent?: string | null
  createdAt: string
  expiresAt?: string | null
  paidAt?: string | null
  invoiceId?: number | null
  invoiceCode?: string | null
}

export interface ReceptionOrdersQuery extends PaginationQuery {
  date?: string
  status?: string
  orderType?: string
  memberId?: string
}

export interface CollectCashRequest {
  amountReceived: number
  note?: string
}

export interface CollectCashResponse {
  order: ReceptionOrderDto
  invoice: ReceptionInvoiceDto
  changeAmount: number
}

/* --- R07: Invoices (Append-Only Void) --- */

export type ReceptionInvoiceStatus = 'ISSUED' | 'VOID' | 'ADJUSTED'

export interface ReceptionInvoiceDto {
  id: number
  invoiceCode: string
  orderId: number
  /** `null` when the API does not supply it; resolve through the order lookup instead of inventing one. */
  orderCode: string | null
  memberId: number
  memberName: string
  memberCode: string
  itemDescription: string
  amount: number
  paymentMethod: 'VIETQR' | 'CASH' | string
  collectorName?: string | null
  status: ReceptionInvoiceStatus
  issuedAt: string
  originalId?: number | null
  originalInvoiceCode?: string | null
  voidReason?: string | null
}

export interface ReceptionInvoicesQuery extends PaginationQuery {
  fromDate?: string
  toDate?: string
  memberId?: string
}

export interface VoidInvoiceRequest {
  reason: string
}

export interface AdjustInvoiceRequest {
  reason: string
  payerName?: string
  content?: string
}

/* --- R08: Needs Action Queue & Refunds --- */

export type NeedsActionItemType = 'NEEDS_ACTION' | 'DUPLICATE' | 'PENDING_REFUND'

export interface NeedsActionItemDto {
  id: number
  type: NeedsActionItemType
  sourceType: 'ORDER' | 'PAYMENT' | 'ENROLLMENT' | string
  sourceId: number
  referenceCode: string
  memberId: number
  memberName: string
  memberCode: string
  targetName: string
  expectedAmount: number | null
  receivedAmount: number
  reason: string
  createdAt: string
  /** MEMBERSHIP, CLASS or CLASS_DIFFERENCE for an order item (ReviewItemDto.OrderType); absent for other sources. */
  orderType?: string | null
  availableTargetClasses?: Array<{ id: number; name: string; seatsLeft: number }>
}

export interface NeedsActionQuery extends PaginationQuery {
  type?: NeedsActionItemType | ''
}

export type ResolveNeedsActionType = 'ACCEPT' | 'TRANSFER_CLASS' | 'REFUND'

export interface ResolveNeedsActionRequest {
  action: ResolveNeedsActionType
  targetClassId?: number
  note?: string
}

/**
 * What POST /api/billing/needs-action/{id}/resolve answered (ResolveOrderDto), after the answer was checked.
 * - `completed`: the review item is resolved (accepted, or transferred with no extra amount to pay).
 * - `awaiting-difference`: the transfer created a payable difference order and the source order stays in the queue
 *   until that order is paid, so the item must NOT be shown as finished.
 */
export type ResolveNeedsActionResult =
  | { outcome: 'completed' }
  | {
      outcome: 'awaiting-difference'
      differenceOrderId: number
      differenceOrderCode: string
      differenceAmount: number
      differenceExpiresAt: string
    }

/** What the resolve answer must agree with: the item that was sent. */
export interface ResolveExpectation {
  memberId: number
}

/** An order read back for reconciliation, after its shape was checked. Identity is compared by the caller. */
export interface VerifiedOrder {
  id: number
  memberId: number
  orderCode: string
  orderType: string
  status: string
  amount: number
}

/** A refund the history read found for one source: the only authoritative proof that a refund was recorded. */
export interface RecordedRefundMatch {
  id: number
  sourceType: string
  sourceId: number
  amount: number
  referenceCode: string
}

export interface RecordRefundRequest {
  transferDate: string
  sourceType: string
  sourceId: number
  amount: number
  referenceCode: string
  reason: string
}

export interface RecordRefundResponse {
  id: number
  sourceType: string
  sourceId: number
  amount: number
  referenceCode: string
  reason: string
  recordedAt: string
}

/* --- R08 / G15: Refund history (GET /api/refunds, RefundHistoryItemDto) --- */

export type RefundSourceType = 'ORDER' | 'PAYMENT' | 'ENROLLMENT'

/**
 * Matches RefundHistoryItemDto. For ORDER and PAYMENT sources `sourceCode` is the order code;
 * for ENROLLMENT it is the class name. `memberId`, `memberName`, `memberCode` and `note` are nullable.
 */
export interface RefundHistoryItemDto {
  id: number
  sourceType: RefundSourceType
  sourceId: number
  sourceCode: string
  memberId: number | null
  memberName: string | null
  memberCode: string | null
  amount: number
  /** DateOnly, 'YYYY-MM-DD' */
  transferDate: string
  referenceCode: string
  note: string | null
  recordedBy: number
  recordedByName: string
  createdAt: string
}

export interface RefundHistoryQuery extends PaginationQuery {
  /** 'YYYY-MM-DD' */
  fromDate?: string
  toDate?: string
  sourceType?: RefundSourceType | ''
}

/* --- R11: Receptionist Daily Cash Summary --- */

/** One cash payment of the signed-in receptionist (CashSummaryItemDto). Nullable fields stay null. */
export interface ReceptionCashTransactionDto {
  paymentId: number
  orderId: number
  orderCode: string
  invoiceId: number | null
  invoiceCode: string | null
  memberName: string | null
  memberCode: string | null
  itemDescription: string | null
  paymentNote: string | null
  amountVnd: number
  paidAt: string
}

export interface ReceptionCashSummaryDto {
  date: string
  collectorName: string
  totalCashVnd: number
  transactionCount: number
  transactions: ReceptionCashTransactionDto[]
}

export type PagedReceptionOrdersResponse = PagedResult<ReceptionOrderDto>
export type PagedReceptionInvoicesResponse = PagedResult<ReceptionInvoiceDto>
export type PagedNeedsActionResponse = PagedResult<NeedsActionItemDto>
