import { httpDownloadBlob, httpRequest } from '@/lib/http/httpClient'
import type { PagedResult } from '@/types/api.types'
import type { BackendInvoiceDto, BackendOrderDto } from './paymentsApi'
import type {
  AdjustInvoiceRequest,
  CollectCashRequest,
  CollectCashResponse,
  NeedsActionItemDto,
  NeedsActionQuery,
  PagedNeedsActionResponse,
  PagedReceptionInvoicesResponse,
  PagedReceptionOrdersResponse,
  ReceptionCashSummaryDto,
  ReceptionInvoiceDto,
  ReceptionInvoicesQuery,
  ReceptionOrderDto,
  ReceptionOrdersQuery,
  RecordRefundRequest,
  RefundHistoryItemDto,
  RefundHistoryQuery,
  VoidInvoiceRequest,
} from '../types/receptionBilling.types'

type Order = BackendOrderDto & { memberId: number; memberName: string }
type Invoice = BackendInvoiceDto & { memberId: number; originalId: number | null }
type QueueItem = {
  className?: string | null
  earliestRefundDate?: string | null
  expectedAmount: number | null
  orderType: string | null
  id: number
  type: 'ORDER' | 'PAYMENT' | 'ENROLLMENT'
  orderCode: string | null
  memberId: number
  memberName: string
  email: string
  reason: string
  receivedAmount: number
  createdAt: string
}
const queueTypes = {
  NEEDS_ACTION: 'ORDER',
  DUPLICATE: 'PAYMENT',
  PENDING_REFUND: 'ENROLLMENT',
} as const

function orderView(o: Order): ReceptionOrderDto {
  return {
    ...o,
    id: Number(o.id),
    memberCode: o.memberCode ?? '—',
    itemName: o.itemName ?? o.orderCode,
    status: o.status as ReceptionOrderDto['status'],
    orderType:
      o.orderType === 'CLASS'
        ? 'CLASS_ENROLLMENT'
        : o.orderType === 'CLASS_DIFFERENCE'
          ? 'CLASS_TRANSFER_DIFF'
          : o.orderType,
  }
}
function invoiceView(i: Invoice): ReceptionInvoiceDto {
  return {
    ...i,
    id: Number(i.id),
    invoiceCode: i.receiptNo,
    orderCode: i.orderCode,
    memberName: i.payerName,
    itemDescription: i.content,
    paymentMethod: i.method ?? '',
    collectorName: i.collectedByName,
    voidReason: i.reason,
    status: i.kind === 'ORIGINAL' ? 'ISSUED' : i.kind === 'VOID' ? 'VOID' : 'ADJUSTED',
  }
}
export async function getReceptionOrdersApi(
  query: ReceptionOrdersQuery = {},
  signal?: AbortSignal,
): Promise<PagedReceptionOrdersResponse> {
  const page = await httpRequest<PagedResult<Order>>('/api/orders', {
    signal,
    query: {
      ...query,
      orderType:
        query.orderType === 'CLASS_ENROLLMENT'
          ? 'CLASS'
          : query.orderType === 'CLASS_TRANSFER_DIFF'
            ? 'CLASS_DIFFERENCE'
            : query.orderType,
    },
  })
  return { ...page, items: page.items.map(orderView) }
}
export async function getReceptionOrderDetailApi(id: number | string, signal?: AbortSignal) {
  return orderView(await httpRequest<Order>(`/api/orders/${id}`, { signal }))
}
export async function collectCashOrderApi(
  id: number | string,
  body: CollectCashRequest,
  signal?: AbortSignal,
): Promise<CollectCashResponse> {
  const res = await httpRequest<{ order: Order; invoice: Invoice; changeAmount: number }>(
    `/api/orders/${id}/cash`,
    { method: 'POST', body, signal },
  )
  return { ...res, order: orderView(res.order), invoice: invoiceView(res.invoice) }
}
export async function getNeedsActionQueueApi(
  query: NeedsActionQuery = {},
  signal?: AbortSignal,
): Promise<PagedNeedsActionResponse> {
  const page = await httpRequest<PagedResult<QueueItem>>('/api/billing/needs-action', {
    signal,
    query: {
      ...query,
      type: query.type ? queueTypes[query.type] : undefined,
      keyword: query.keyword?.trim() || undefined,
    },
  })
  return {
    ...page,
    items: page.items.map((q): NeedsActionItemDto => ({
      ...q,
      sourceType: q.type,
      sourceId: q.id,
      type:
        q.type === 'ORDER' ? 'NEEDS_ACTION' : q.type === 'PAYMENT' ? 'DUPLICATE' : 'PENDING_REFUND',
      memberCode: q.email,
      referenceCode: q.orderCode ?? `Đăng ký #${q.id}`,
      targetName: q.type === 'ENROLLMENT' ? `Hoàn học phí · ${q.className ?? 'Lớp học'}${q.orderCode ? ` · Đăng ký #${q.id}` : ''}` : q.orderType === 'MEMBERSHIP'
        ? 'Gói thành viên' : q.orderType === 'CLASS_DIFFERENCE' ? 'Chênh lệch chuyển lớp' : 'Học phí lớp',
    })),
  }
}
export function recordRefundApi(payload: RecordRefundRequest, signal?: AbortSignal) {
  const { reason, ...fields } = payload
  return httpRequest('/api/refunds', { method: 'POST', body: { ...fields, note: reason }, signal })
}
/** GET /api/refunds: recorded refund transactions (requires refund.record), newest transfer date first. */
export function getRefundHistoryApi(
  query: RefundHistoryQuery = {},
  signal?: AbortSignal,
): Promise<PagedResult<RefundHistoryItemDto>> {
  return httpRequest<PagedResult<RefundHistoryItemDto>>('/api/refunds', { signal, query: { ...query } })
}
export async function getReceptionInvoicesApi(
  query: ReceptionInvoicesQuery = {},
  signal?: AbortSignal,
): Promise<PagedReceptionInvoicesResponse> {
  const page = await httpRequest<PagedResult<Invoice>>('/api/invoices', {
    signal,
    query: { ...query },
  })
  return { ...page, items: page.items.map(invoiceView) }
}
export async function getReceptionInvoiceDetailApi(id: number | string, signal?: AbortSignal) {
  const detail = await httpRequest<{ invoice: Invoice }>(`/api/invoices/${id}`, { signal })
  const receipt = invoiceView(detail.invoice)
  if (receipt.originalId == null) return receipt
  const original = await httpRequest<{ invoice: Invoice }>(`/api/invoices/${receipt.originalId}`, { signal })
  return { ...receipt, originalInvoiceCode: original.invoice.receiptNo }
}
export function downloadReceptionInvoicePdfApi(
  id: number | string,
  _invoice?: ReceptionInvoiceDto,
  signal?: AbortSignal,
) {
  return httpDownloadBlob(`/api/invoices/${id}/pdf`, { signal })
}
export async function voidReceptionInvoiceApi(
  id: number | string,
  payload: VoidInvoiceRequest,
  signal?: AbortSignal,
) {
  return invoiceView(
    await httpRequest<Invoice>(`/api/invoices/${id}/void`, {
      method: 'POST',
      body: { ...payload, confirm: true },
      signal,
    }),
  )
}
export async function adjustReceptionInvoiceApi(
  id: number | string,
  payload: AdjustInvoiceRequest,
  signal?: AbortSignal,
) {
  return invoiceView(
    await httpRequest<Invoice>(`/api/invoices/${id}/adjust`, {
      method: 'POST',
      body: payload,
      signal,
    }),
  )
}
export async function getReceptionCashSummaryApi(
  signal?: AbortSignal,
): Promise<ReceptionCashSummaryDto> {
  const res = await httpRequest<{
    date: string
    totalAmount: number
    items: Array<{
      paymentId: number
      orderId: number
      orderCode: string
      amount: number
      receivedAt: string
      memberName?: string | null
      memberCode?: string | null
      itemDescription?: string | null
      invoiceId?: number | null
      invoiceCode?: string | null
      paymentNote?: string | null
    }>
  }>('/api/reports/cash-summary/me', { signal })
  return {
    date: res.date,
    // The endpoint does not return the collector: the page falls back to the signed-in user.
    collectorName: '',
    totalCashVnd: res.totalAmount,
    transactionCount: res.items.length,
    transactions: res.items.map((item) => ({
      paymentId: item.paymentId,
      orderId: item.orderId,
      orderCode: item.orderCode,
      invoiceId: item.invoiceId ?? null,
      invoiceCode: item.invoiceCode ?? null,
      memberName: item.memberName ?? null,
      memberCode: item.memberCode ?? null,
      itemDescription: item.itemDescription ?? null,
      paymentNote: item.paymentNote ?? null,
      amountVnd: item.amount,
      paidAt: item.receivedAt,
    })),
  }
}
