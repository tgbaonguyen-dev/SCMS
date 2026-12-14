import { createContext } from 'react'
import type {
  MembershipCheckoutPreview,
  MembershipHistoryItem,
  MembershipPlan,
  MembershipSummary,
} from '@/features/membership/types/membership.types'
import type { PaymentOrder, ReceiptRecord } from '@/features/payments/types/payment.types'
import type { BackendMemberTodoItemDto } from '@/features/scheduling/api/schedulingApi'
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
  /** Per-field messages of a rejected API call, keyed like the request body. */
  fieldErrors?: Record<string, string[]>
  /** The sign-in that started the call was replaced or ended; nothing was applied and the caller must stay silent. */
  signInChanged?: boolean
}

export type PortalReadStatus = 'loading' | 'ready' | 'error'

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
  receipts: ReceiptRecord[]
  tickets: SupportTicket[]
  isLoadingPortalData: boolean
  portalDataError: string | null
  /** Status of the last GET /api/members/me/schedule; 'error' means the enrolled list below may be stale. */
  scheduleStatus: PortalReadStatus
  refreshPortalData: () => Promise<void>
  getMembershipCheckoutPreview: (planId: string) => MembershipCheckoutPreview | null
  createMembershipOrder: (planId: string) => Promise<ActionResult<PaymentOrder>>
  bookClass: (
    classId: string,
  ) => Promise<ActionResult<{ order?: PaymentOrder; freeEnrolled?: boolean }>>
  cancelPendingOrder: (order: string | PaymentOrder) => Promise<ActionResult>
  /** Resolves with the enrollment status the server returned (AWAITING_REFUND or CANCELLED). */
  /**
   * Cancels an enrolment. `data.status` is what the server returned (AWAITING_REFUND or CANCELLED) and the local schedule
   * is reconciled with it at once; `data.scheduleRefreshed` is false when the follow-up reload of the schedule failed.
   */
  cancelPaidEnrollment: (
    enrollmentId: string,
  ) => Promise<ActionResult<{ status: string; scheduleRefreshed: boolean }>>
  chooseCancelledClassRefund: (noticeId: string) => Promise<ActionResult>
  chooseCancelledClassTransfer: (
    noticeId: string,
    targetClassId: string,
  ) => Promise<ActionResult<{ order?: PaymentOrder }>>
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
