import { vietQrBankName } from '../vietQrBank'
import { httpRequest } from '@/lib/http/httpClient'
import type { PagedResult, PaginationQuery } from '@/types/api.types'
import {
  ORDER_STATUS,
  ORDER_TYPE,
  RECEIPT_STATUS,
  type OrderStatus,
  type OrderType,
  type PaymentOrder,
  type ReceiptRecord,
  type ReceiptStatus,
} from '../types/payment.types'
import { httpDownloadBlob, type BlobDownloadResult } from '@/lib/http/httpClient'

/* --- Backend DTO Contracts (docs/design/API-SPEC.md Section 7) --- */

export interface BackendOrderDto {
  paymentMethod?: 'CASH' | 'VIETQR' | null
  receivedAmount?: number
  memberCode?: string | null
  invoiceId?: number | null
  memberName?: string
  id: number | string
  orderCode: string
  transferContent?: string | null
  orderType: string
  itemId?: number | string | null
  itemName?: string | null
  itemSubtitle?: string | null
  amount: number
  status: string
  qrContent?: string | null
  accountNumber?: string | null
  accountName?: string | null
  createdAt: string
  expiresAt: string
  paidAt?: string | null
  receiptCode?: string | null
  invoiceCode?: string | null
  anomalyCode?: string | null
  anomalyReason?: string | null
}

export interface BackendInvoiceDto {
  orderCode: string
  id: number | string
  receiptNo: string
  orderId: number
  issuedAt: string
  payerName: string
  memberCode: string
  content: string
  amount: number
  method: string | null
  collectedByName: string | null
  kind: 'ORIGINAL' | 'VOID' | 'ADJUSTMENT'
  reason: string | null
}

export interface OrdersQuery extends PaginationQuery {
  date?: string
  status?: string
  orderType?: string
  memberId?: number | string
}

export interface InvoicesQuery extends PaginationQuery {
  fromDate?: string
  toDate?: string
  memberId?: number | string
}

export type TransactionSortField = 'date' | 'amount' | 'orderCode'
export type SortDirection = 'asc' | 'desc'

export interface TransactionHistoryFilters {
  keyword?: string
  status?: string
  method?: string
  fromDate?: string
  toDate?: string
  sortBy?: TransactionSortField
  sortDir?: SortDirection
}

export interface TransactionHistoryItem {
  orderId: number
  orderCreatedAt: string
  memberName: string
  memberCode: string
  providerTxnId: string | null
  orderCode: string
  transactionCode: string | null
  method: 'VIETQR' | 'CASH'
  amount: number
  qrCreatedAt: string | null
  paidAt: string | null
  status: string
}

export function getTransactionHistory(page: number, pageSize: number, signal: AbortSignal, filters: TransactionHistoryFilters) {
  return httpRequest<PagedResult<TransactionHistoryItem>>('/api/transactions', {
    method: 'GET', query: { ...filters, page, pageSize }, signal,
  })
}

/* --- Mappers --- */

function normalizeOrderStatus(status: string): OrderStatus {
  const upper = status.toUpperCase()
  if (upper === 'PAID') return ORDER_STATUS.Paid
  if (upper === 'EXPIRED') return ORDER_STATUS.Expired
  if (upper === 'CANCELLED') return ORDER_STATUS.Cancelled
  if (upper === 'NEEDS_REVIEW') {
    return ORDER_STATUS.NeedsResolution
  }
  if (upper === 'RESOLVED') return ORDER_STATUS.Resolved
  return ORDER_STATUS.Pending
}

function normalizeOrderType(orderType: string): OrderType {
  const upper = orderType.toUpperCase()
  if (upper.includes('MEMBERSHIP')) return ORDER_TYPE.Membership
  if (upper.includes('TRANSFER') || upper.includes('DIFF')) return ORDER_TYPE.ClassTransferDiff
  return ORDER_TYPE.ClassEnrollment
}

function normalizeReceiptStatus(status: string): ReceiptStatus {
  const upper = status.toUpperCase()
  if (upper === 'VOID' || upper === 'VOIDED') return RECEIPT_STATUS.Voided
  if (upper === 'ADJUSTMENT') return RECEIPT_STATUS.Adjusted
  return RECEIPT_STATUS.Issued
}

export function mapOrderDtoToUi(dto: BackendOrderDto): PaymentOrder {
  return {
    id: String(dto.id),
    orderCode: dto.orderCode,
    invoiceId: dto.invoiceId,
    paymentMethod: dto.paymentMethod,
    transferContent: dto.transferContent ?? dto.orderCode,
    orderType: normalizeOrderType(dto.orderType),
    itemId: dto.itemId !== undefined && dto.itemId !== null ? String(dto.itemId) : '',
    itemName: dto.itemName ?? dto.orderCode,
    itemSubtitle: dto.itemSubtitle ?? 'Đơn thanh toán dịch vụ Kinetra',
    amountVnd: dto.amount,
    status: normalizeOrderStatus(dto.status),
    qrContent: dto.qrContent ?? undefined,
    bankName: vietQrBankName(dto.qrContent),
    bankAccountNumber: dto.accountNumber ?? '',
    bankAccountName: dto.accountName ?? '',
    createdAtIso: dto.createdAt,
    expiresAtMs: new Date(dto.expiresAt).getTime(),
    paidAtIso: dto.paidAt ?? undefined,
    receiptCode: dto.receiptCode ?? dto.invoiceCode ?? undefined,
    anomalyCode: dto.anomalyCode ?? undefined,
    anomalyReason: dto.anomalyReason ?? undefined,
  }
}

export function mapInvoiceDtoToReceiptUi(dto: BackendInvoiceDto): ReceiptRecord {
  return {
    id: String(dto.id),
    receiptCode: dto.receiptNo,
    orderCode: dto.orderCode,
    issuedAtIso: dto.issuedAt,
    memberName: dto.payerName,
    memberCode: dto.memberCode,
    itemDescription: dto.content,
    amountVnd: dto.amount,
    paymentMethod: dto.method === 'CASH' ? 'Cash' : dto.method === 'VIETQR' ? 'VietQR' : null,
    collectorName: dto.collectedByName ?? undefined,
    status: normalizeReceiptStatus(dto.kind),
    note: dto.reason ?? undefined,
  }
}

/* --- REST API Functions (docs/design/API-SPEC.md Section 7) --- */

/** UC35, UC38 (M07) — GET /api/orders */
export function getMyOrdersApi(
  query: OrdersQuery = {},
  signal?: AbortSignal,
): Promise<PagedResult<BackendOrderDto>> {
  return httpRequest<PagedResult<BackendOrderDto>>('/api/orders', {
    method: 'GET',
    query: {
      date: query.date,
      status: query.status,
      orderType: query.orderType,
      memberId: query.memberId,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    },
    signal,
  })
}

/** UC35 (M06 polling) — GET /api/orders/{id} */
export function getOrderDetailApi(
  orderId: number | string,
  signal?: AbortSignal,
): Promise<BackendOrderDto> {
  return httpRequest<BackendOrderDto>(`/api/orders/${encodeURIComponent(String(orderId))}`, {
    method: 'GET',
    signal,
  })
}

export function cancelMembershipOrderApi(orderId: string): Promise<void> {
  return httpRequest<void>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' })
}

export function createOrderQrApi(orderId: number | string, signal?: AbortSignal) {
  return httpRequest<
    Pick<BackendOrderDto, 'qrContent' | 'accountName' | 'accountNumber' | 'transferContent'>
  >(`/api/orders/${encodeURIComponent(String(orderId))}/qr`, { method: 'POST', signal })
}

export function getMyInvoicesApi(
  query: InvoicesQuery = {},
  signal?: AbortSignal,
): Promise<PagedResult<BackendInvoiceDto>> {
  return httpRequest<PagedResult<BackendInvoiceDto>>('/api/invoices', {
    method: 'GET',
    query: {
      fromDate: query.fromDate,
      toDate: query.toDate,
      memberId: query.memberId,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 50,
    },
    signal,
  })
}

/** UC38 (M11) — GET /api/invoices/{id} */
export async function getInvoiceDetailApi(
  invoiceId: number | string,
  signal?: AbortSignal,
): Promise<BackendInvoiceDto> {
  const detail = await httpRequest<{ invoice: BackendInvoiceDto }>(
    `/api/invoices/${encodeURIComponent(String(invoiceId))}`,
    {
      method: 'GET',
      signal,
    },
  )
  return detail.invoice
}

/** UC38 (M11) — GET /api/invoices/{id}/pdf (200 application/pdf from QuestPDF) */
export function downloadInvoicePdfApi(
  invoiceId: number | string,
  signal?: AbortSignal,
): Promise<BlobDownloadResult> {
  return httpDownloadBlob(`/api/invoices/${encodeURIComponent(String(invoiceId))}/pdf`, {
    method: 'GET',
    signal,
  })
}
