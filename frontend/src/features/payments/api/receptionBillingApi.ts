import { httpDownloadBlob, httpRequest } from '@/lib/http/httpClient'
import { isPositiveId, isRecord, UnverifiedAcknowledgementError } from '@/lib/http/mutationFailure'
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
  RecordedRefundMatch,
  RecordRefundRequest,
  RefundHistoryItemDto,
  RefundHistoryQuery,
  ResolveExpectation,
  ResolveNeedsActionRequest,
  ResolveNeedsActionResult,
  VerifiedOrder,
  VoidInvoiceRequest,
} from '../types/receptionBilling.types'

type Order = BackendOrderDto & { memberId: number; memberName: string }
type Invoice = BackendInvoiceDto & {
  memberId: number
  originalId: number | null
  /** ORIGINAL, ADJUSTMENT or VOID (SCMS.Domain Invoice.Kind). */
  kind: string
  /** The backend does not serialize the order code on invoices (InvoiceDto.OrderCode is internal). */
  orderCode?: string | null
}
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
    // Never build a code from the numeric order id: it is shown only when the API really supplies it.
    orderCode: typeof i.orderCode === 'string' && i.orderCode ? i.orderCode : null,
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
/**
 * POST /api/billing/needs-action/{id}/resolve. The answer is checked against the request that was sent (the order id,
 * the member, the action): a 2xx answer that does not match is reported as unverified, because the write may have been
 * applied to something else or not at all. A transfer that needs an extra payment comes back as `awaiting-difference`.
 */
export async function resolveNeedsActionApi(
  id: number,
  body: ResolveNeedsActionRequest,
  expected: ResolveExpectation,
  signal?: AbortSignal,
): Promise<ResolveNeedsActionResult> {
  const answer = await httpRequest<unknown>(`/api/billing/needs-action/${id}/resolve`, {
    method: 'POST',
    body,
    signal,
  })
  const unverified = () => new UnverifiedAcknowledgementError('thao tác xử lý')
  // `differenceOrder` is always serialized by the backend (null when there is none); a missing key is not "none".
  if (!isRecord(answer) || !('differenceOrder' in answer) || !isRecord(answer.order)) throw unverified()
  const { order } = answer
  if (order.id !== id || order.memberId !== expected.memberId || typeof order.status !== 'string') throw unverified()
  const difference = answer.differenceOrder
  if (difference === null) {
    if (order.status !== 'RESOLVED') throw unverified()
    return { outcome: 'completed' }
  }
  if (
    body.action !== 'TRANSFER_CLASS' ||
    order.status !== 'NEEDS_REVIEW' ||
    !isRecord(difference) ||
    !isPositiveId(difference.id) ||
    difference.id === id ||
    typeof difference.orderCode !== 'string' ||
    !difference.orderCode ||
    difference.memberId !== expected.memberId ||
    difference.orderType !== 'CLASS_DIFFERENCE' ||
    difference.status !== 'PENDING' ||
    !isPositiveId(difference.amount) ||
    typeof difference.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(difference.expiresAt))
  ) {
    throw unverified()
  }
  return {
    outcome: 'awaiting-difference',
    differenceOrderId: difference.id,
    differenceOrderCode: difference.orderCode,
    differenceAmount: difference.amount,
    differenceExpiresAt: difference.expiresAt,
  }
}

/**
 * POST /api/refunds. The 201 answer must be the refund that was asked for (same source, amount, reference and date);
 * any other 2xx answer is unverified, not a success.
 */
export async function recordRefundApi(payload: RecordRefundRequest, signal?: AbortSignal): Promise<RecordedRefundMatch> {
  const { reason, ...fields } = payload
  const recorded = await httpRequest<unknown>('/api/refunds', {
    method: 'POST',
    body: { ...fields, note: reason },
    signal,
  })
  if (
    !isRecord(recorded) ||
    !isPositiveId(recorded.id) ||
    recorded.sourceType !== payload.sourceType ||
    recorded.sourceId !== payload.sourceId ||
    recorded.amount !== payload.amount ||
    recorded.referenceCode !== payload.referenceCode ||
    recorded.transferDate !== payload.transferDate
  ) {
    throw new UnverifiedAcknowledgementError('thao tác ghi nhận hoàn tiền')
  }
  return {
    id: recorded.id,
    sourceType: payload.sourceType,
    sourceId: payload.sourceId,
    amount: payload.amount,
    referenceCode: payload.referenceCode,
  }
}
/** GET /api/refunds: recorded refund transactions (requires refund.record), newest transfer date first. */
export function getRefundHistoryApi(
  query: RefundHistoryQuery = {},
  signal?: AbortSignal,
): Promise<PagedResult<RefundHistoryItemDto>> {
  return httpRequest<PagedResult<RefundHistoryItemDto>>('/api/refunds', { signal, query: { ...query } })
}

/**
 * GET /api/orders/{id} for reconciliation. Only the fields needed to establish identity are kept and each one is checked;
 * an answer of another shape is unverified. Whether the order is the right one is for the caller to decide.
 */
export async function readOrderForReconciliationApi(id: number, signal?: AbortSignal): Promise<VerifiedOrder> {
  const order = await httpRequest<unknown>(`/api/orders/${id}`, { signal })
  if (
    !isRecord(order) ||
    !isPositiveId(order.id) ||
    !isPositiveId(order.memberId) ||
    typeof order.orderCode !== 'string' ||
    !order.orderCode ||
    typeof order.orderType !== 'string' ||
    typeof order.status !== 'string' ||
    typeof order.amount !== 'number' ||
    !Number.isSafeInteger(order.amount)
  ) {
    throw new UnverifiedAcknowledgementError('đơn hàng')
  }
  return {
    id: order.id,
    memberId: order.memberId,
    orderCode: order.orderCode,
    orderType: order.orderType,
    status: order.status,
    amount: order.amount,
  }
}

const REFUND_CHECK_PAGE_SIZE = 50
const REFUND_CHECK_MAX_PAGES = 40

/**
 * Read-only: looks for the refund of one source in the recorded refunds (GET /api/refunds, `refund.record`), through the
 * shared `getRefundHistoryApi`. A match on source, amount, reference and member is the only proof that the refund was
 * recorded. `undefined` means "not seen yet", never "not recorded": the server may still be committing. A read failure,
 * a malformed page or a history too long to scan throws, so the caller keeps its lock.
 */
export async function findRecordedRefundApi(
  wanted: { sourceType: string; sourceId: number; memberId: number; amount: number; referenceCode: string },
  signal?: AbortSignal,
): Promise<RecordedRefundMatch | undefined> {
  const sourceType = wanted.sourceType as RefundHistoryQuery['sourceType']
  for (let page = 1; page <= REFUND_CHECK_MAX_PAGES; page += 1) {
    // The typed helper is trusted for transport only: the shape of the answer is checked again here.
    const result: unknown = await getRefundHistoryApi({ sourceType, page, pageSize: REFUND_CHECK_PAGE_SIZE }, signal)
    if (!isRecord(result) || !Array.isArray(result.items) || typeof result.totalCount !== 'number') {
      throw new UnverifiedAcknowledgementError('lịch sử hoàn tiền')
    }
    for (const row of result.items as Array<Partial<RefundHistoryItemDto> | null>) {
      if (
        isRecord(row) &&
        isPositiveId(row.id) &&
        row.sourceType === wanted.sourceType &&
        row.sourceId === wanted.sourceId &&
        row.amount === wanted.amount &&
        row.referenceCode === wanted.referenceCode
      ) {
        // The source, amount and reference match. The refund is only accepted for the SAME member: a row naming another
        // member (or none) cannot be tied to this operation, so the check fails and the caller keeps its lock.
        if (row.memberId !== wanted.memberId) throw new UnverifiedAcknowledgementError('lịch sử hoàn tiền (không khớp học viên)')
        const { memberId: _member, ...match } = wanted
        return { ...match, id: row.id }
      }
    }
    if (!result.items.length || page * REFUND_CHECK_PAGE_SIZE >= result.totalCount) return undefined
  }
  throw new Error('Lịch sử hoàn tiền quá dài để kiểm tra đầy đủ.')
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
const ORDER_CODE_LOOKUP_CONCURRENCY = 6

/**
 * Order codes for invoices, through the authorized order lookup (GET /api/orders/{id}).
 * An order that cannot be read is simply absent from the result: the caller shows that honestly.
 */
export async function getOrderCodesByIdApi(
  orderIds: number[],
  signal?: AbortSignal,
): Promise<Map<number, string>> {
  const codes = new Map<number, string>()
  const queue = [...new Set(orderIds)]
  async function worker() {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      try {
        const order = await httpRequest<{ orderCode?: string }>(`/api/orders/${id}`, { signal })
        if (order.orderCode) codes.set(id, order.orderCode)
      } catch {
        if (signal?.aborted) return
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(ORDER_CODE_LOOKUP_CONCURRENCY, queue.length) }, () => worker()),
  )
  return codes
}

export type OrderReceiptSelection =
  | { status: 'found'; invoice: ReceptionInvoiceDto; kind: 'ORIGINAL' | 'ADJUSTMENT'; adjustmentCount: number }
  | { status: 'voided' }
  | { status: 'none' }

const RECEIPT_PAGE_SIZE = 100
const RECEIPT_MAX_PAGES = 20

/**
 * Picks the receipt to print for one order: the latest ADJUSTMENT of that order, otherwise its ORIGINAL.
 * Receipts are matched by `orderId` (never by member), "latest" is by `issuedAt` then by id (ids come from one
 * sequence), and an order whose receipt was voided is reported instead of printing a cancelled receipt.
 * Needs `receipt.print`, like the receipts list it reads.
 */
export async function selectOrderReceiptApi(
  order: { id: number; memberId: number },
  signal?: AbortSignal,
): Promise<OrderReceiptSelection> {
  const forOrder: Invoice[] = []
  let seen = 0
  for (let page = 1; page <= RECEIPT_MAX_PAGES; page += 1) {
    const result = await httpRequest<PagedResult<Invoice>>('/api/invoices', {
      signal,
      query: { memberId: order.memberId, page, pageSize: RECEIPT_PAGE_SIZE },
    })
    forOrder.push(...result.items.filter((invoice) => Number(invoice.orderId) === order.id))
    seen += result.items.length
    if (!result.items.length || seen >= result.totalCount) break
    if (page === RECEIPT_MAX_PAGES) {
      throw new Error('Học viên có quá nhiều biên nhận, chưa xác định được biên nhận mới nhất của đơn này.')
    }
  }
  if (forOrder.some((invoice) => invoice.kind === 'VOID')) return { status: 'voided' }
  const newestFirst = (a: Invoice, b: Invoice) =>
    Date.parse(b.issuedAt) - Date.parse(a.issuedAt) || Number(b.id) - Number(a.id)
  const adjustments = forOrder.filter((invoice) => invoice.kind === 'ADJUSTMENT').sort(newestFirst)
  if (adjustments.length) {
    return {
      status: 'found',
      invoice: invoiceView(adjustments[0]),
      kind: 'ADJUSTMENT',
      adjustmentCount: adjustments.length,
    }
  }
  const original = forOrder.filter((invoice) => invoice.kind === 'ORIGINAL').sort(newestFirst)[0]
  return original
    ? { status: 'found', invoice: invoiceView(original), kind: 'ORIGINAL', adjustmentCount: 0 }
    : { status: 'none' }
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
