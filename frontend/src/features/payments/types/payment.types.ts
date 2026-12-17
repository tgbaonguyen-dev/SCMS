export const ORDER_STATUS = {
  Pending: 'Pending',
  Paid: 'Paid',
  Expired: 'Expired',
  Cancelled: 'Cancelled',
  NeedsResolution: 'NeedsResolution',
  Resolved: 'Resolved',
} as const

export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS]

export const ORDER_TYPE = {
  Membership: 'Membership',
  ClassEnrollment: 'ClassEnrollment',
  ClassTransferDiff: 'ClassTransferDiff',
} as const

export type OrderType = (typeof ORDER_TYPE)[keyof typeof ORDER_TYPE]

export interface PaymentOrder {
  id: string
  invoiceId?: number | null
  paymentMethod?: string | null
  orderCode: string
  transferContent: string
  orderType: OrderType
  itemId: string
  itemName: string
  itemSubtitle: string
  amountVnd: number
  status: OrderStatus
  qrCodeUrl?: string
  qrContent?: string
  bankName: string
  bankAccountNumber: string
  bankAccountName: string
  createdAtIso: string
  expiresAtMs: number
  paidAtIso?: string
  receiptCode?: string
  anomalyCode?: string
  anomalyReason?: string
  enrollmentId?: string
  transferSourceNoticeId?: string
}

export const RECEIPT_STATUS = {
  Issued: 'Issued',
  Adjusted: 'Adjusted',
  Voided: 'Voided',
} as const

export type ReceiptStatus = (typeof RECEIPT_STATUS)[keyof typeof RECEIPT_STATUS]

export interface ReceiptRecord {
  id: string
  receiptCode: string
  orderCode: string
  issuedAtIso: string
  memberName: string
  memberCode: string
  itemDescription: string
  amountVnd: number
  paymentMethod: 'VietQR' | 'Cash' | null
  collectorName?: string
  status: ReceiptStatus
  note?: string
}
