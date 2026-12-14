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
  ResolveNeedsActionRequest,
  VoidInvoiceRequest,
} from '../types/receptionBilling.types'

type Order = BackendOrderDto & { memberId: number; memberName: string }
type Invoice = BackendInvoiceDto & { memberId: number; originalId: number | null }
type QueueItem = {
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
    memberCode: String(o.memberId),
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
    orderCode: String(i.orderId),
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
    query: { ...query, type: query.type ? queueTypes[query.type] : undefined },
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
      referenceCode: q.orderCode ?? String(q.id),
      targetName: q.orderCode ?? '',
      expectedAmount: null,
    })),
  }
}
export function resolveNeedsActionApi(
  id: number | string,
  body: ResolveNeedsActionRequest,
  signal?: AbortSignal,
) {
  return httpRequest<void>(`/api/billing/needs-action/${id}/resolve`, {
    method: 'POST',
    body,
    signal,
  })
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
  return invoiceView(detail.invoice)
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
    items: Array<{ orderId: number; orderCode: string; amount: number; receivedAt: string }>
  }>('/api/reports/cash-summary/me', { signal })
  return {
    date: res.date,
    collectorName: '',
    totalCashVnd: res.totalAmount,
    transactionCount: res.items.length,
    transactions: res.items.map((i) => ({
      ...i,
      paidAt: i.receivedAt,
      amountVnd: i.amount,
      memberCode: '',
      memberName: '—',
      itemDescription: '—',
    })),
  }
}
