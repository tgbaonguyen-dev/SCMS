import { createContext } from 'react'
import type {
  MembershipCheckoutPreview,
  MembershipHistoryItem,
  MembershipPlan,
  MembershipSummary,
} from '@/features/membership/types/membership.types'
import type { PaymentOrder, ReceiptRecord } from '@/features/payments/types/payment.types'
import type { BackendMemberTodoItemDto } from '@/features/scheduling/api/schedulingApi'
import type { ChoiceLedgerEntry } from '@/features/scheduling/utils/choiceLedger'
import type {
  CancelledClassChoiceItem,
  MemberClassSession,
  MemberEnrollment,
  OpenClassItem,
} from '@/features/scheduling/types/scheduling.types'
import type {
  CreateSupportTicketInput,
  SupportTicket,
} from '@/features/support/types/support.types'

export interface ActionResult<T = void> {
  ok: boolean
  data?: T
  error?: string
  existingOrderId?: string
  /** HTTP status of a rejected API call, e.g. 409 for an existing pending order. */
  errorStatus?: number
  /** The request got no definitive answer (lost response, timeout or server error): the mutation may or may not have been applied. */
  outcomeUnknown?: boolean
  /** Per-field messages of a rejected API call, keyed like the request body. */
  fieldErrors?: Record<string, string[]>
  /** The sign-in that started the call was replaced or ended; nothing was applied and the caller must stay silent. */
  signInChanged?: boolean
}

export type PortalReadStatus = 'loading' | 'ready' | 'error'

/** Outcome of each read behind the Member portal, so a failed read is never shown as "no data". */
export interface PortalReadStatuses {
  /** GET /api/public/classes (first page used by the portal). */
  classes: PortalReadStatus
  /** GET /api/members/me/schedule. */
  schedule: PortalReadStatus
  /** GET /api/members/me/dashboard (also carries the cancelled-class notices). */
  dashboard: PortalReadStatus
  /** GET /api/orders. */
  orders: PortalReadStatus
  /** GET /api/invoices. */
  receipts: PortalReadStatus
}

/** Result of a cancelled-class choice that the server accepted. */
export interface CancelledChoiceOutcome {
  /** False when the mutation succeeded but the follow-up reload of portal data failed: never submit it again. */
  refreshed: boolean
}

/** What a read-only check of the server found after a choice whose outcome was unknown. */
export type ChoiceReconciliation =
  /** The notice no longer awaits a choice: something was applied (or the deadline passed); the screen must not claim which. */
  | 'closed'
  /** A difference order is pending: the choice was applied and payment is the next step. */
  | 'pending-order'
  /** A pending order recorded earlier for this choice is gone and the notice awaits again: the earlier choice is settled. */
  | 'released'
  /** The notice still awaits a choice and nothing identifies the earlier request: the outcome stays unknown and locked. */
  | 'unresolved'

export interface MemberPortalContextValue {
  plans: MembershipPlan[]
  plansStatus: PortalReadStatus
  reloadPlans: () => Promise<void>
  /** Status of GET /api/memberships/me for the signed-in member only. */
  membershipsStatus: PortalReadStatus
  reloadMemberships: () => Promise<void>
  membershipHistory: MembershipHistoryItem[]
  membershipSummary: MembershipSummary
  openClasses: OpenClassItem[]
  enrollments: MemberEnrollment[]
  sessions: MemberClassSession[]
  cancelledChoices: CancelledClassChoiceItem[]
  todoItems: BackendMemberTodoItemDto[]
  orders: PaymentOrder[]
  /** Pending class-difference orders from the dashboard. The API does not say which cancelled notice an order belongs to. */
  pendingDifferenceOrders: PaymentOrder[]
  /** Choices of the signed-in account whose outcome is not settled, by notice id. Survives reload. */
  unresolvedChoices: Record<string, ChoiceLedgerEntry>
  receipts: ReceiptRecord[]
  tickets: SupportTicket[]
  isLoadingPortalData: boolean
  portalDataError: string | null
  /** Status of the last GET /api/members/me/schedule; 'error' means the enrolled list below may be stale. */
  scheduleStatus: PortalReadStatus
  portalReadStatus: PortalReadStatuses
  refreshPortalData: () => Promise<void>
  getMembershipCheckoutPreview: (planId: string) => MembershipCheckoutPreview | null
  createMembershipOrder: (planId: string) => Promise<ActionResult<PaymentOrder>>
  bookClass: (
    classId: string,
  ) => Promise<ActionResult<{ order?: PaymentOrder; freeEnrolled?: boolean }>>
  cancelPendingOrder: (order: string | PaymentOrder) => Promise<ActionResult>
  /**
   * Cancels an enrolment. `data.status` is what the server returned (AWAITING_REFUND or CANCELLED) and the local schedule
   * is reconciled with it at once; `data.scheduleRefreshed` is false when the follow-up reload of the schedule failed.
   */
  cancelPaidEnrollment: (
    enrollmentId: string,
  ) => Promise<ActionResult<{ status: string; scheduleRefreshed: boolean }>>
  chooseCancelledClassRefund: (noticeId: string) => Promise<ActionResult<CancelledChoiceOutcome>>
  chooseCancelledClassTransfer: (
    noticeId: string,
    targetClassId: string,
  ) => Promise<ActionResult<CancelledChoiceOutcome & { order?: PaymentOrder }>>
  /** Read-only: asks the server what became of a choice whose outcome was unknown. Never submits anything. */
  reconcileCancelledChoice: (noticeId: string) => Promise<ActionResult<{ outcome: ChoiceReconciliation }>>
  refreshOrderStatus: (orderId: string) => Promise<ActionResult<PaymentOrder>>
  downloadReceiptPdf: (
    receiptId: string,
  ) => Promise<ActionResult<{ blob: Blob; filename?: string }>>
  simulateOrderPaid: (orderId: string) => ActionResult<PaymentOrder>
  simulateOrderExpired: (orderId: string) => ActionResult<PaymentOrder>
  simulateOrderAnomaly: (orderId: string, reason?: string) => ActionResult<PaymentOrder>
  createSupportTicket: (input: CreateSupportTicketInput) => Promise<ActionResult<SupportTicket>>
}

export const MemberPortalContext = createContext<MemberPortalContextValue | null>(null)
