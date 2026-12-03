import {
  ApiError,
  httpDownloadBlob,
  httpRequest,
  type BlobDownloadResult,
} from '@/lib/http/httpClient'
import type {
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
  RecordRefundResponse,
  ResolveNeedsActionRequest,
  VoidInvoiceRequest,
} from '../types/receptionBilling.types'

const STORAGE_KEYS = {
  ORDERS: 'scms_reception_orders_v1',
  INVOICES: 'scms_reception_invoices_v1',
  NEEDS_ACTION: 'scms_reception_needs_action_v1',
} as const

function todayIso(): string {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/* --- 404-only DEV fallback seed (used ONLY when Flow 3 BE controllers return 404 on dev) --- */

function buildSeedOrders(): ReceptionOrderDto[] {
  const today = todayIso()
  return [
    {
      id: 901,
      orderCode: 'DH2026-000901',
      orderType: 'MEMBERSHIP',
      memberId: 5,
      memberName: 'Nguyễn Văn An',
      memberCode: 'HV00001',
      itemName: 'Gói Tự Tập 90 Ngày',
      amount: 1690000,
      status: 'PENDING',
      paymentMethod: null,
      createdAt: `${today}T08:15:00Z`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    },
    {
      id: 902,
      orderCode: 'DH2026-000902',
      orderType: 'CLASS_ENROLLMENT',
      memberId: 6,
      memberName: 'Phạm Thùy Linh',
      memberCode: 'HV00002',
      itemName: 'Boxing Nền Tảng — K12',
      amount: 2400000,
      status: 'PENDING',
      paymentMethod: null,
      createdAt: `${today}T09:05:00Z`,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    },
    {
      id: 895,
      orderCode: 'DH2026-000895',
      orderType: 'MEMBERSHIP',
      memberId: 5,
      memberName: 'Nguyễn Văn An',
      memberCode: 'HV00001',
      itemName: 'Gói Tự Tập 30 Ngày',
      amount: 650000,
      status: 'PAID',
      paymentMethod: 'CASH',
      createdAt: `${today}T07:30:00Z`,
      paidAt: `${today}T07:32:00Z`,
      invoiceId: 501,
      invoiceCode: 'BN2026-000501',
    },
  ]
}

function buildSeedInvoices(): ReceptionInvoiceDto[] {
  const today = todayIso()
  return [
    {
      id: 501,
      invoiceCode: 'BN2026-000501',
      orderId: 895,
      orderCode: 'DH2026-000895',
      memberId: 5,
      memberName: 'Nguyễn Văn An',
      memberCode: 'HV00001',
      itemDescription: 'Gói Tự Tập 30 Ngày',
      amount: 650000,
      paymentMethod: 'CASH',
      collectorName: 'Lê Thị Lan',
      status: 'ISSUED',
      issuedAt: `${today}T07:32:00Z`,
    },
    {
      id: 500,
      invoiceCode: 'BN2026-000500',
      orderId: 890,
      orderCode: 'DH2026-000890',
      memberId: 6,
      memberName: 'Phạm Thùy Linh',
      memberCode: 'HV00002',
      itemDescription: 'Bơi Sải Cơ Bản — K15',
      amount: 2100000,
      paymentMethod: 'VIETQR',
      collectorName: null,
      status: 'ISSUED',
      issuedAt: `${today}T06:45:00Z`,
    },
  ]
}

function buildSeedNeedsAction(): NeedsActionItemDto[] {
  const today = todayIso()
  return [
    {
      id: 301,
      type: 'NEEDS_ACTION',
      sourceType: 'ORDER',
      sourceId: 881,
      referenceCode: 'DH2026-000881',
      memberId: 5,
      memberName: 'Nguyễn Văn An',
      memberCode: 'HV00001',
      targetName: 'Bơi Sải Cơ Bản — K15',
      expectedAmount: 2100000,
      receivedAmount: 2100000,
      reason: 'Chuyển khoản VietQR trễ sau khi hết hạn 15 phút và lớp đã hết chỗ giữ tạm (FR-3.6).',
      createdAt: `${today}T08:10:00Z`,
      availableTargetClasses: [
        { id: 1, name: 'Boxing Nền Tảng — K12', seatsLeft: 3 },
        { id: 3, name: 'Yoga Sáng Phục Hồi — K09', seatsLeft: 6 },
      ],
    },
    {
      id: 302,
      type: 'DUPLICATE',
      sourceType: 'PAYMENT',
      sourceId: 412,
      referenceCode: 'TXN-VQR-992841',
      memberId: 6,
      memberName: 'Phạm Thùy Linh',
      memberCode: 'HV00002',
      targetName: 'Gói Tự Tập 90 Ngày',
      expectedAmount: 1690000,
      receivedAmount: 1690000,
      reason: 'Khách hàng chuyển khoản trùng lần 2 cho đơn đã thanh toán thành công.',
      createdAt: `${today}T08:40:00Z`,
    },
    {
      id: 303,
      type: 'PENDING_REFUND',
      sourceType: 'ENROLLMENT',
      sourceId: 219,
      referenceCode: 'ENR-2026-0219',
      memberId: 5,
      memberName: 'Nguyễn Văn An',
      memberCode: 'HV00001',
      targetName: 'Mat Pilates Cơ Bản — K04 (Hủy do thiếu sĩ số)',
      expectedAmount: 1800000,
      receivedAmount: 1800000,
      reason: 'Học viên chọn phương án hoàn tiền 100% khi trung tâm hủy lớp (BR-6).',
      createdAt: `${today}T09:00:00Z`,
    },
  ]
}

function readLocal<T>(key: string, fallback: () => T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch {
    // ignore
  }
  return fallback()
}

function writeLocal<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore
  }
}

async function withNotFoundFallback<T>(
  requestFn: () => Promise<T>,
  fallbackFn: () => T,
): Promise<T> {
  try {
    return await requestFn()
  } catch (error) {
    if (import.meta.env.DEV && error instanceof ApiError && error.status === 404) {
      return fallbackFn()
    }
    throw error
  }
}

/* --- 11 Real Backend REST API Functions (with 404-only DEV fallback) --- */

/** R07 — GET /api/orders */
export function getReceptionOrdersApi(
  query: ReceptionOrdersQuery = {},
  signal?: AbortSignal,
): Promise<PagedReceptionOrdersResponse> {
  return withNotFoundFallback(
    () =>
      httpRequest<PagedReceptionOrdersResponse>('/api/orders', {
        method: 'GET',
        auth: true,
        query: {
          date: query.date,
          status: query.status,
          orderType: query.orderType,
          memberId: query.memberId,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 20,
        },
        signal,
      }),
    () => {
      const all = readLocal(STORAGE_KEYS.ORDERS, buildSeedOrders)
      const filtered = all.filter((o) => {
        if (query.date && o.createdAt.slice(0, 10) !== query.date) return false
        if (query.status && o.status !== query.status) return false
        if (query.orderType && o.orderType !== query.orderType) return false
        if (query.memberId && String(o.memberId) !== query.memberId) return false
        return true
      })
      const page = query.page ?? 1
      const pageSize = query.pageSize ?? 20
      return {
        items: filtered.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        totalCount: filtered.length,
      }
    },
  )
}

/** R06/R07 — GET /api/orders/{id} */
export function getReceptionOrderDetailApi(
  orderId: number | string,
  signal?: AbortSignal,
): Promise<ReceptionOrderDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<ReceptionOrderDto>(`/api/orders/${encodeURIComponent(String(orderId))}`, {
        method: 'GET',
        auth: true,
        signal,
      }),
    () => {
      const all = readLocal(STORAGE_KEYS.ORDERS, buildSeedOrders)
      const found = all.find((o) => String(o.id) === String(orderId))
      if (!found) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy đơn hàng.' })
      }
      return found
    },
  )
}

/** R06 — POST /api/orders/{id}/cash */
export function collectCashOrderApi(
  orderId: number | string,
  payload: CollectCashRequest,
  signal?: AbortSignal,
): Promise<CollectCashResponse> {
  return withNotFoundFallback(
    () =>
      httpRequest<CollectCashResponse>(
        `/api/orders/${encodeURIComponent(String(orderId))}/cash`,
        {
          method: 'POST',
          auth: true,
          body: payload,
          signal,
        },
      ),
    () => {
      const orders = readLocal(STORAGE_KEYS.ORDERS, buildSeedOrders)
      const target = orders.find((o) => String(o.id) === String(orderId))
      if (!target) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy đơn hàng.' })
      }
      if (payload.amountReceived < target.amount) {
        throw new ApiError({
          status: 400,
          code: 'INSUFFICIENT_CASH',
          message: 'Số tiền khách đưa nhỏ hơn số phải thu.',
        })
      }
      const nowIso = new Date().toISOString()
      const invoices = readLocal(STORAGE_KEYS.INVOICES, buildSeedInvoices)
      const nextInvoiceId = Math.max(500, ...invoices.map((i) => i.id)) + 1
      const invoiceCode = `BN2026-${String(nextInvoiceId).padStart(6, '0')}`
      const newInvoice: ReceptionInvoiceDto = {
        id: nextInvoiceId,
        invoiceCode,
        orderId: target.id,
        orderCode: target.orderCode,
        memberId: target.memberId,
        memberName: target.memberName,
        memberCode: target.memberCode,
        itemDescription: target.itemName,
        amount: target.amount,
        paymentMethod: 'CASH',
        collectorName: 'Lê Thị Lan',
        status: 'ISSUED',
        issuedAt: nowIso,
      }
      const updatedOrder: ReceptionOrderDto = {
        ...target,
        status: 'PAID',
        paymentMethod: 'CASH',
        paidAt: nowIso,
        invoiceId: nextInvoiceId,
        invoiceCode,
      }
      writeLocal(
        STORAGE_KEYS.ORDERS,
        orders.map((o) => (o.id === target.id ? updatedOrder : o)),
      )
      writeLocal(STORAGE_KEYS.INVOICES, [newInvoice, ...invoices])
      return {
        order: updatedOrder,
        invoice: newInvoice,
        changeAmount: payload.amountReceived - target.amount,
      }
    },
  )
}

/** R08 — GET /api/billing/needs-action */
export function getNeedsActionQueueApi(
  query: NeedsActionQuery = {},
  signal?: AbortSignal,
): Promise<PagedNeedsActionResponse> {
  return withNotFoundFallback(
    () =>
      httpRequest<PagedNeedsActionResponse>('/api/billing/needs-action', {
        method: 'GET',
        auth: true,
        query: {
          type: query.type || undefined,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 20,
        },
        signal,
      }),
    () => {
      const all = readLocal(STORAGE_KEYS.NEEDS_ACTION, buildSeedNeedsAction)
      const filtered = query.type ? all.filter((i) => i.type === query.type) : all
      const page = query.page ?? 1
      const pageSize = query.pageSize ?? 20
      return {
        items: filtered.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        totalCount: filtered.length,
      }
    },
  )
}

/** R08 — POST /api/billing/needs-action/{id}/resolve */
export function resolveNeedsActionApi(
  itemId: number | string,
  payload: ResolveNeedsActionRequest,
  signal?: AbortSignal,
): Promise<void> {
  return withNotFoundFallback(
    () =>
      httpRequest<void>(
        `/api/billing/needs-action/${encodeURIComponent(String(itemId))}/resolve`,
        {
          method: 'POST',
          auth: true,
          body: payload,
          signal,
        },
      ),
    () => {
      const all = readLocal(STORAGE_KEYS.NEEDS_ACTION, buildSeedNeedsAction)
      writeLocal(
        STORAGE_KEYS.NEEDS_ACTION,
        all.filter((i) => String(i.id) !== String(itemId)),
      )
    },
  )
}

/** R08 — POST /api/refunds */
export function recordRefundApi(
  payload: RecordRefundRequest,
  needsActionQueueItemId?: number | string,
  signal?: AbortSignal,
): Promise<RecordRefundResponse> {
  return withNotFoundFallback(
    () =>
      httpRequest<RecordRefundResponse>('/api/refunds', {
        method: 'POST',
        auth: true,
        body: payload,
        signal,
      }),
    () => {
      const all = readLocal(STORAGE_KEYS.NEEDS_ACTION, buildSeedNeedsAction)
      writeLocal(
        STORAGE_KEYS.NEEDS_ACTION,
        all.filter(
          (i) =>
            String(i.id) !== String(needsActionQueueItemId) &&
            !(i.sourceType === payload.sourceType && i.sourceId === payload.sourceId),
        ),
      )
      return {
        id: Date.now(),
        ...payload,
        recordedAt: new Date().toISOString(),
      }
    },
  )
}

/** R07 — GET /api/invoices */
export function getReceptionInvoicesApi(
  query: ReceptionInvoicesQuery = {},
  signal?: AbortSignal,
): Promise<PagedReceptionInvoicesResponse> {
  return withNotFoundFallback(
    () =>
      httpRequest<PagedReceptionInvoicesResponse>('/api/invoices', {
        method: 'GET',
        auth: true,
        query: {
          fromDate: query.fromDate,
          toDate: query.toDate,
          memberId: query.memberId,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 20,
        },
        signal,
      }),
    () => {
      const all = readLocal(STORAGE_KEYS.INVOICES, buildSeedInvoices)
      const filtered = all.filter((inv) => {
        const day = inv.issuedAt.slice(0, 10)
        if (query.fromDate && day < query.fromDate) return false
        if (query.toDate && day > query.toDate) return false
        if (query.memberId && String(inv.memberId) !== query.memberId) return false
        return true
      })
      const page = query.page ?? 1
      const pageSize = query.pageSize ?? 20
      return {
        items: filtered.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
        totalCount: filtered.length,
      }
    },
  )
}

/** R07 — GET /api/invoices/{id} */
export function getReceptionInvoiceDetailApi(
  invoiceId: number | string,
  signal?: AbortSignal,
): Promise<ReceptionInvoiceDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<ReceptionInvoiceDto>(
        `/api/invoices/${encodeURIComponent(String(invoiceId))}`,
        {
          method: 'GET',
          auth: true,
          signal,
        },
      ),
    () => {
      const all = readLocal(STORAGE_KEYS.INVOICES, buildSeedInvoices)
      const found = all.find((inv) => String(inv.id) === String(invoiceId))
      if (!found) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy biên nhận.' })
      }
      return found
    },
  )
}

/** R06/R07 — GET /api/invoices/{id}/pdf (application/pdf from QuestPDF) */
export async function downloadReceptionInvoicePdfApi(
  invoiceId: number | string,
  invoiceHint?: ReceptionInvoiceDto,
  signal?: AbortSignal,
): Promise<BlobDownloadResult> {
  try {
    return await httpDownloadBlob(`/api/invoices/${encodeURIComponent(String(invoiceId))}/pdf`, {
      method: 'GET',
      auth: true,
      signal,
    })
  } catch (error) {
    if (!(import.meta.env.DEV && error instanceof ApiError && error.status === 404)) {
      throw error
    }
    const inv =
      invoiceHint ??
      readLocal(STORAGE_KEYS.INVOICES, buildSeedInvoices).find(
        (i) => String(i.id) === String(invoiceId),
      )
    const code = inv?.invoiceCode ?? `BN-${invoiceId}`
    const lines = [
      `KINETRA SPORTS CENTER - BIEN NHAN NOI BO (${code})`,
      `Khong phai hoa don dien tu (UC38)`,
      `Hoc vien: ${inv?.memberName ?? ''} (${inv?.memberCode ?? ''})`,
      `Ma don: ${inv?.orderCode ?? ''}`,
      `Noi dung: ${inv?.itemDescription ?? ''}`,
      `So tien: ${inv ? new Intl.NumberFormat('vi-VN').format(inv.amount) : 0} VND`,
      `Phuong thuc: ${inv?.paymentMethod ?? 'CASH'} | Trang thai: ${inv?.status ?? 'ISSUED'}`,
      `Ngay phat hanh: ${inv?.issuedAt ?? new Date().toISOString()}`,
    ]
    const stream = lines
      .map((line, i) => `BT /F1 11 Tf 40 ${520 - i * 22} Td (${line.replace(/[()\\]/g, '')}) Tj ET`)
      .join('\n')
    const pdf = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n5 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000309 00000 n \ntrailer << /Size 6 /Root 1 0 R >>\nstartxref\n${360 + stream.length}\n%%EOF`
    return {
      blob: new Blob([pdf], { type: 'application/pdf' }),
      filename: `${code}.pdf`,
    }
  }
}

/** R07 — POST /api/invoices/{id}/void (append-only VOID pointing to original_id) */
export function voidReceptionInvoiceApi(
  invoiceId: number | string,
  payload: VoidInvoiceRequest,
  signal?: AbortSignal,
): Promise<ReceptionInvoiceDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<ReceptionInvoiceDto>(
        `/api/invoices/${encodeURIComponent(String(invoiceId))}/void`,
        {
          method: 'POST',
          auth: true,
          body: payload,
          signal,
        },
      ),
    () => {
      const invoices = readLocal(STORAGE_KEYS.INVOICES, buildSeedInvoices)
      const original = invoices.find((i) => String(i.id) === String(invoiceId))
      if (!original) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Không tìm thấy biên nhận gốc.' })
      }
      const nextId = Math.max(500, ...invoices.map((i) => i.id)) + 1
      const voidInvoice: ReceptionInvoiceDto = {
        ...original,
        id: nextId,
        invoiceCode: `VOID-${original.invoiceCode}`,
        status: 'VOID',
        issuedAt: new Date().toISOString(),
        originalId: original.id,
        originalInvoiceCode: original.invoiceCode,
        voidReason: payload.reason.trim(),
      }
      writeLocal(STORAGE_KEYS.INVOICES, [voidInvoice, ...invoices])
      return voidInvoice
    },
  )
}

/** R11 — GET /api/reports/cash-summary/me?date= */
export function getReceptionCashSummaryApi(
  date: string,
  signal?: AbortSignal,
): Promise<ReceptionCashSummaryDto> {
  return withNotFoundFallback(
    () =>
      httpRequest<ReceptionCashSummaryDto>('/api/reports/cash-summary/me', {
        method: 'GET',
        auth: true,
        query: { date },
        signal,
      }),
    () => {
      const invoices = readLocal(STORAGE_KEYS.INVOICES, buildSeedInvoices)
      const cashInvoices = invoices.filter(
        (inv) =>
          inv.paymentMethod.toUpperCase() === 'CASH' &&
          inv.status === 'ISSUED' &&
          inv.issuedAt.slice(0, 10) === date,
      )
      return {
        date,
        collectorName: 'Lê Thị Lan',
        totalCashVnd: cashInvoices.reduce((sum, inv) => sum + inv.amount, 0),
        transactionCount: cashInvoices.length,
        transactions: cashInvoices.map((inv) => ({
          orderId: inv.orderId,
          orderCode: inv.orderCode,
          invoiceId: inv.id,
          invoiceCode: inv.invoiceCode,
          memberName: inv.memberName,
          memberCode: inv.memberCode,
          itemDescription: inv.itemDescription,
          amountVnd: inv.amount,
          paidAt: inv.issuedAt,
        })),
      }
    },
  )
}
