import { createContext } from 'react'
import type {
  MembershipCheckoutPreview,
  MembershipHistoryItem,
  MembershipPlan,
  MembershipSummary,
} from '@/features/membership/types/membership.types'
import type { PaymentOrder, ReceiptRecord } from '@/features/payments/types/payment.types'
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
}

export interface MemberPortalContextValue {
  plans: MembershipPlan[]
  membershipHistory: MembershipHistoryItem[]
  membershipSummary: MembershipSummary
  openClasses: OpenClassItem[]
  enrollments: MemberEnrollment[]
  sessions: MemberClassSession[]
  cancelledChoices: CancelledClassChoiceItem[]
  orders: PaymentOrder[]
  receipts: ReceiptRecord[]
  tickets: SupportTicket[]
  isLoadingPortalData: boolean
  portalDataError: string | null
  refreshPortalData: () => Promise<void>
  getMembershipCheckoutPreview: (planId: string) => MembershipCheckoutPreview | null
  createMembershipOrder: (planId: string) => Promise<ActionResult<PaymentOrder>>
  bookClass: (
    classId: string,
  ) => Promise<ActionResult<{ order?: PaymentOrder; freeEnrolled?: boolean }>>
  cancelPendingOrder: (orderId: string) => Promise<ActionResult>
  cancelPaidEnrollment: (enrollmentId: string) => Promise<ActionResult>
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
