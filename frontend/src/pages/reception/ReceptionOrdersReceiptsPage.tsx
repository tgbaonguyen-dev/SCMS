import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Ban, Banknote, Download, Eye, FilePenLine, Printer } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { TableCardSkeleton } from '@/components/ui/Skeleton'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  downloadReceptionInvoicePdfApi,
  getOrderCodesByIdApi,
  getReceptionInvoiceDetailApi,
  getReceptionInvoicesApi,
  getReceptionOrdersApi,
  selectOrderReceiptApi,
  voidReceptionInvoiceApi,
} from '@/features/payments/api/receptionBillingApi'
import { AdjustInvoiceModal } from '@/features/payments/components/AdjustInvoiceModal'
import { CashCollectionModal } from '@/features/payments/components/CashCollectionModal'
import type {
  ReceptionInvoiceDto,
  ReceptionOrderDto,
} from '@/features/payments/types/receptionBilling.types'
import { useToast } from '@/hooks/useToast'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn, todayIso } from '@/utils/date'
import { getEnumMeta, ORDER_STATUS_META, PAYMENT_METHOD_META } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface ReceptionOrdersReceiptsPageProps {
  initialTab?: 'orders' | 'invoices'
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function getInvoiceStatusMeta(status: string): {
  tone: 'success' | 'warning' | 'danger'
  label: string
} {
  switch (status.toUpperCase()) {
    case 'VOID':
      return { tone: 'danger', label: 'Biên nhận hủy' }
    case 'ADJUSTMENT':
    case 'ADJUSTED':
      return { tone: 'warning', label: 'Biên nhận điều chỉnh' }
    default:
      return { tone: 'success', label: 'Bản gốc' }
  }
}

/**
 * Screen: R07 · Danh sách Đơn hàng & Biên nhận tại quầy (+ R06 Modal thu tiền mặt, PDF, Void)
 * UC36, UC38
 */
export function ReceptionOrdersReceiptsPage({
  initialTab = 'orders',
  onNavigate,
  onLoggedOut,
}: ReceptionOrdersReceiptsPageProps) {
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  const canCollectCash = hasPermission('payment.cash')
  const canPrintReceipt = hasPermission('receipt.print')
  const canVoidReceipt = hasPermission('receipt.void')
  const [requestedTab, setActiveTab] = useState<'orders' | 'invoices'>(() =>
    initialTab === 'invoices' && canPrintReceipt ? 'invoices' : 'orders',
  )
  // Receipts need receipt.print; an account that may only read orders (for example refund.record) never sees that tab.
  const activeTab = canPrintReceipt ? requestedTab : 'orders'

  // Orders state
  const [orderDate, setOrderDate] = useState('')
  const [orderStatus, setOrderStatus] = useState('')
  const [orderPage, setOrderPage] = useState(1)
  const [orders, setOrders] = useState<ReceptionOrderDto[]>([])
  const [ordersTotal, setOrdersTotal] = useState(0)
  const [isLoadingOrders, setIsLoadingOrders] = useState(true)
  const [cashModalOrder, setCashModalOrder] = useState<ReceptionOrderDto | null>(null)

  // Invoices state
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [invoices, setInvoices] = useState<ReceptionInvoiceDto[]>([])
  const [invoicesTotal, setInvoicesTotal] = useState(0)
  const [isLoadingInvoices, setIsLoadingInvoices] = useState(false)
  const [detailInvoice, setDetailInvoice] = useState<ReceptionInvoiceDto | null>(null)
  const [adjustTarget, setAdjustTarget] = useState<ReceptionInvoiceDto | null>(null)
  const [voidTarget, setVoidTarget] = useState<ReceptionInvoiceDto | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState<string | null>(null)
  const [isVoiding, setIsVoiding] = useState(false)
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<number | null>(null)
  const [printingOrderId, setPrintingOrderId] = useState<number | null>(null)
  const printLock = useRef(false)
  // Order codes the invoice API does not carry, read through the order lookup; absent means "not known".
  const [orderCodes, setOrderCodes] = useState<Map<number, string>>(() => new Map())
  const requestedOrderCodes = useRef(new Set<number>())

  const voidedOriginalIds = useMemo(
    () =>
      new Set(
        invoices
          .filter((item) => item.status === 'VOID' && item.originalId != null)
          .map((item) => Number(item.originalId)),
      ),
    [invoices],
  )

  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const orderCodeLabel = (inv: ReceptionInvoiceDto) => {
    const code = inv.orderCode ?? orderCodes.get(inv.orderId)
    return code ? `Đơn ${code}` : 'Mã đơn chưa xác định'
  }

  const loadOrders = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoadingOrders(true)
      setErrorMsg(null)
      try {
        const res = await getReceptionOrdersApi(
          {
            date: orderDate || undefined,
            status: orderStatus || undefined,
            page: orderPage,
            pageSize: 50,
          },
          signal,
        )
        if (!signal?.aborted) {
          setOrders(res.items ?? [])
          setOrdersTotal(res.totalCount ?? 0)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách đơn hàng.')
        }
      } finally {
        if (!signal?.aborted) setIsLoadingOrders(false)
      }
    },
    [orderDate, orderStatus, orderPage],
  )

  const resolveOrderCodes = useCallback(async (orderIds: number[], signal?: AbortSignal) => {
    const missing = orderIds.filter((id) => !requestedOrderCodes.current.has(id))
    if (!missing.length) return
    missing.forEach((id) => requestedOrderCodes.current.add(id))
    const found = await getOrderCodesByIdApi(missing, signal)
    if (signal?.aborted) {
      // An aborted lookup must be retried by the next load.
      missing.forEach((id) => requestedOrderCodes.current.delete(id))
      return
    }
    if (found.size) setOrderCodes((previous) => new Map([...previous, ...found]))
  }, [])

  const loadInvoices = useCallback(
    async (signal?: AbortSignal) => {
      if (!canPrintReceipt) {
        setInvoices([])
        setInvoicesTotal(0)
        setIsLoadingInvoices(false)
        return
      }
      if (fromDate && toDate && fromDate > toDate) {
        setErrorMsg('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
        return
      }
      setIsLoadingInvoices(true)
      setErrorMsg(null)
      try {
        const res = await getReceptionInvoicesApi(
          {
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            page: 1,
            pageSize: 50,
          },
          signal,
        )
        if (!signal?.aborted) {
          setInvoices(res.items ?? [])
          setInvoicesTotal(res.totalCount ?? 0)
          void resolveOrderCodes((res.items ?? []).map((item) => item.orderId), signal)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách biên nhận.')
        }
      } finally {
        if (!signal?.aborted) setIsLoadingInvoices(false)
      }
    },
    [canPrintReceipt, fromDate, toDate, resolveOrderCodes],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      if (activeTab === 'orders') {
        void loadOrders(controller.signal)
      } else {
        void loadInvoices(controller.signal)
      }
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [activeTab, loadInvoices, loadOrders])

  const handleDownloadPdf = async (invoiceId: number, hint?: ReceptionInvoiceDto) => {
    setDownloadingInvoiceId(invoiceId)
    try {
      const file = await downloadReceptionInvoicePdfApi(invoiceId, hint)
      const url = URL.createObjectURL(file.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.filename ?? `${hint?.invoiceCode ?? `BN-${invoiceId}`}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast({
        variant: 'success',
        title: `Đã tải biên nhận PDF`,
        description: `Tệp ${link.download} đã sẵn sàng in khổ A5.`,
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Không thể tải PDF biên nhận',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setDownloadingInvoiceId(null)
    }
  }

  const handleViewInvoiceDetail = async (inv: ReceptionInvoiceDto) => {
    try {
      const fresh = await getReceptionInvoiceDetailApi(inv.id)
      setDetailInvoice(fresh)
    } catch {
      setDetailInvoice(inv)
    }
  }

  /** Orders tab: print the latest adjustment receipt of this order, otherwise its original receipt. */
  const handlePrintOrderReceipt = async (order: ReceptionOrderDto) => {
    if (printLock.current) return
    printLock.current = true
    setPrintingOrderId(order.id)
    try {
      const selection = await selectOrderReceiptApi({ id: order.id, memberId: order.memberId })
      if (selection.status === 'voided') {
        showToast({
          variant: 'warning',
          title: 'Biên nhận của đơn này đã bị hủy',
          description: 'Không in biên nhận đã hủy. Mở tab Biên nhận để xem bản hủy.',
        })
        return
      }
      if (selection.status === 'none') {
        showToast({
          variant: 'warning',
          title: 'Chưa tìm thấy biên nhận của đơn này',
          description: 'Đơn đã thanh toán nhưng chưa có biên nhận để in. Kiểm tra lại ở tab Biên nhận.',
        })
        return
      }
      await handleDownloadPdf(selection.invoice.id, selection.invoice)
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Không thể chọn biên nhận để in',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      printLock.current = false
      setPrintingOrderId(null)
    }
  }

  const handleConfirmVoid = async () => {
    if (!voidTarget) return
    const reason = voidReason.trim()
    if (reason.length < 5 || reason.length > 500) {
      setVoidError('Lý do hủy biên nhận phải từ 5 đến 500 ký tự.')
      return
    }
    setIsVoiding(true)
    setVoidError(null)
    setErrorMsg(null)
    try {
      const voided = await voidReceptionInvoiceApi(voidTarget.id, { reason })
      showToast({
        variant: 'success',
        title: `Đã phát hành biên nhận hủy ${voided.invoiceCode}`,
        description: `Trỏ về biên nhận gốc ${voidTarget.invoiceCode} (chỉ ghi mới, không xóa bản cũ).`,
      })
      setVoidTarget(null)
      setVoidReason('')
      void loadInvoices()
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : 'Không thể hủy biên nhận lúc này.')
    } finally {
      setIsVoiding(false)
    }
  }

  return (
    <ReceptionPortalLayout
      activeNav="orders"
      title="Đơn Hàng & Biên Nhận"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Tabs & Filters */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md"
        >
          <section className="flex flex-wrap items-end justify-between gap-[14px]">
            <div className="flex flex-wrap items-center gap-[8px]" role="tablist" aria-label="Quản lý quầy">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'orders'}
                onClick={() => setActiveTab('orders')}
                className={`cursor-pointer whitespace-nowrap rounded-lg border px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                  activeTab === 'orders'
                    ? 'border-brand-orange bg-brand-orange text-[#09090b]'
                    : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
                }`}
              >
                Đơn hàng (<AnimatedNumber value={ordersTotal} />)
              </button>
              {canPrintReceipt && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'invoices'}
                onClick={() => setActiveTab('invoices')}
                className={`cursor-pointer whitespace-nowrap rounded-lg border px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                  activeTab === 'invoices'
                    ? 'border-brand-orange bg-brand-orange text-[#09090b]'
                    : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
                }`}
              >
                Biên nhận (<AnimatedNumber value={invoicesTotal} />)
              </button>
              )}
            </div>

            {activeTab === 'orders' ? (
              <div className="flex flex-wrap items-end gap-[10px]">
                <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                  <span className="whitespace-nowrap">Ngày tạo</span>
                  <DatePicker
                    value={orderDate}
                    onChange={(e) => { setOrderDate(e.target.value); setOrderPage(1) }}
                    className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                  <span className="whitespace-nowrap">Trạng thái</span>
                  <Select
                    value={orderStatus}
                    onChange={(e) => { setOrderStatus(e.target.value); setOrderPage(1) }}
                    className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="PENDING">Chờ thanh toán</option>
                    <option value="PAID">Đã thanh toán</option>
                    <option value="NEEDS_REVIEW">Cần xử lý</option>
                    <option value="EXPIRED">Hết hạn</option>
                    <option value="CANCELLED">Đã hủy</option>
                    <option value="RESOLVED">Đã xử lý</option>
                  </Select>
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  className="whitespace-nowrap"
                  onClick={() => {
                    setOrderDate(todayIso())
                    setOrderPage(1)
                    setOrderStatus('')
                  }}
                >
                  Hôm nay
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-[10px]">
                <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                  <span className="whitespace-nowrap">Từ ngày</span>
                  <DatePicker
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                  <span className="whitespace-nowrap">Đến ngày</span>
                  <DatePicker
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="h-[36px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                </label>
              </div>
            )}
          </section>
        </motion.div>

        {errorMsg && <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />}

        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          isLoadingOrders ? (
            <TableCardSkeleton columns={6} rows={5} label="Đang tải danh sách đơn hàng..." />
          ) : (
            <motion.section
              key="orders-table"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md"
            >
              {orders.length === 0 ? (
                <p className="px-4 py-[28px] text-center font-sans text-[14px] text-text-muted">
                  Không có đơn hàng nào khớp bộ lọc hiện tại.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-sans text-[13px]">
                    <thead className="border-b border-white/[0.08] bg-[#121318]/90 text-[12px] font-medium text-text-muted">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Mã đơn</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Nội dung</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Số tiền</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {orders.map((order) => {
                        const statusMeta = getEnumMeta(ORDER_STATUS_META, order.status)
                        return (
                          <tr key={order.id} className="transition-colors hover:bg-white/[0.03]">
                            <td className="whitespace-nowrap px-4 py-3">
                              <button
                                type="button"
                                className="cursor-pointer whitespace-nowrap font-mono font-semibold text-brand-orange underline"
                                onClick={() => onNavigate(`/reception/orders?orderId=${encodeURIComponent(order.id)}`)}
                              >
                                {order.orderCode}
                              </button>
                              <p className="whitespace-nowrap text-[11px] tabular-nums text-text-muted">
                                {formatDateTimeVn(order.createdAt)}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="whitespace-nowrap font-medium text-text-primary">{order.memberName}</p>
                              <p className="whitespace-nowrap font-mono text-[11px] text-text-muted">
                                {order.memberCode}
                              </p>
                            </td>
                            <td className="min-w-[180px] px-4 py-3 text-text-secondary">
                              {order.itemName}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right font-display text-[16px] font-bold tabular-nums text-text-primary">
                              {formatVnd(order.amount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusDot
                                tone={statusMeta.tone === 'neutral' ? 'muted' : statusMeta.tone}
                                label={statusMeta.label}
                                className="whitespace-nowrap"
                              />
                              {order.invoiceCode && (
                                <p className="mt-[2px] whitespace-nowrap font-mono text-[11px] text-text-muted">
                                  BN: {order.invoiceCode}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <TableActionGroup>
                                {order.status === 'PENDING' && canCollectCash && (
                                  <TableIconAction
                                    label="Thu tiền mặt"
                                    aria-label="Thu tiền mặt"
                                    tone="accent"
                                    icon={<Banknote className="h-4 w-4" aria-hidden="true" />}
                                    onClick={() => setCashModalOrder(order)}
                                  />
                                )}
                                {order.status === 'PAID' && canPrintReceipt && (
                                  <TableIconAction
                                    label="In biên nhận PDF"
                                    aria-label="In biên nhận PDF"
                                    disabled={printingOrderId !== null || downloadingInvoiceId !== null}
                                    icon={<Printer className="h-4 w-4" aria-hidden="true" />}
                                    onClick={() => {
                                      void handlePrintOrderReceipt(order)
                                    }}
                                  />
                                )}
                              </TableActionGroup>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.section>
          )
        )}

        {activeTab === 'orders' && (ordersTotal > 50 || orderPage > 1) && <nav aria-label="Phân trang đơn hàng" className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" className="whitespace-nowrap" disabled={isLoadingOrders || orderPage === 1} onClick={() => setOrderPage(orderPage - 1)}>Trang trước</Button>
          <span className="whitespace-nowrap tabular-nums">Trang {orderPage}</span>
          <Button variant="secondary" className="whitespace-nowrap" disabled={isLoadingOrders || orderPage * 50 >= ordersTotal} onClick={() => setOrderPage(orderPage + 1)}>Trang sau</Button>
        </nav>}
        {/* TAB 2: INVOICES */}
        {activeTab === 'invoices' && (
          isLoadingInvoices ? (
            <TableCardSkeleton columns={6} rows={5} label="Đang tải danh sách biên nhận..." />
          ) : (
            <motion.section
              key="invoices-table"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md"
            >
              {invoices.length === 0 ? (
                <p className="px-4 py-[28px] text-center font-sans text-[14px] text-text-muted">
                  Chưa có biên nhận nào trong khoảng thời gian đã chọn.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-sans text-[13px]">
                    <thead className="border-b border-white/[0.08] bg-[#121318]/90 text-[12px] font-medium text-text-muted">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Mã biên nhận</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Nội dung / Đơn</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Số tiền / PT</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {invoices.map((inv) => {
                        const statusMeta = getInvoiceStatusMeta(inv.status)
                        return (
                          <tr key={inv.id} className="transition-colors hover:bg-white/[0.03]">
                            <td className="whitespace-nowrap px-4 py-3">
                              <p className="font-mono font-semibold text-brand-orange">
                                {inv.invoiceCode}
                              </p>
                              <p className="text-[11px] tabular-nums text-text-muted">
                                {formatDateTimeVn(inv.issuedAt)}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="whitespace-nowrap font-medium text-text-primary">{inv.memberName}</p>
                              <p className="whitespace-nowrap font-mono text-[11px] text-text-muted">
                                {inv.memberCode}
                              </p>
                            </td>
                            <td className="min-w-[200px] px-4 py-3">
                              <p className="text-text-primary">{inv.itemDescription}</p>
                              <p className="whitespace-nowrap font-mono text-[11px] text-text-muted">
                                {orderCodeLabel(inv)}
                                {inv.originalInvoiceCode ? ` · Gốc ${inv.originalInvoiceCode}` : ''}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <p className="font-display text-[16px] font-bold tabular-nums text-text-primary">
                                {formatVnd(inv.amount)}
                              </p>
                              <p className="whitespace-nowrap text-[11px] text-text-muted">
                                {getEnumMeta(PAYMENT_METHOD_META, inv.paymentMethod, '—').label}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <StatusDot
                                tone={statusMeta.tone}
                                label={statusMeta.label}
                                className="whitespace-nowrap"
                              />
                              {inv.voidReason && (
                                <p className="mt-[2px] max-w-[220px] text-[11px] text-rose-300">
                                  Lý do: {inv.voidReason}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <TableActionGroup>
                                <TableIconAction
                                  label="Chi tiết"
                                  aria-label="Chi tiết"
                                  icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                                  onClick={() => {
                                    void handleViewInvoiceDetail(inv)
                                  }}
                                />
                                {canPrintReceipt && (
                                  <TableIconAction
                                    label="Tải PDF"
                                    aria-label="Tải PDF"
                                    disabled={downloadingInvoiceId === inv.id}
                                    icon={<Download className="h-4 w-4" aria-hidden="true" />}
                                    onClick={() => {
                                      void handleDownloadPdf(inv.id, inv)
                                    }}
                                  />
                                )}
                                {inv.status === 'ISSUED' && canVoidReceipt && !voidedOriginalIds.has(inv.id) && (
                                  <>
                                    <TableIconAction
                                      label="Điều chỉnh biên nhận"
                                      aria-label="Điều chỉnh biên nhận"
                                      icon={<FilePenLine className="h-4 w-4" aria-hidden="true" />}
                                      onClick={() => {
                                        setAdjustTarget(inv)
                                        setErrorMsg(null)
                                      }}
                                    />
                                    <TableIconAction
                                      label="Hủy biên nhận"
                                      aria-label="Hủy biên nhận"
                                      tone="danger"
                                      icon={<Ban className="h-4 w-4" aria-hidden="true" />}
                                      onClick={() => {
                                        setVoidTarget(inv)
                                        setVoidReason('')
                                        setVoidError(null)
                                        setErrorMsg(null)
                                      }}
                                    />
                                  </>
                                )}
                              </TableActionGroup>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </motion.section>
          )
        )}

        {/* R06 Cash Collection Modal */}
        {cashModalOrder && (
          <CashCollectionModal
            order={cashModalOrder}
            onClose={() => setCashModalOrder(null)}
            onCollected={() => {
              void loadOrders()
            }}
          />
        )}

        {/* Invoice Detail Modal */}
        {detailInvoice && (
          <ManagementDialog
            title={`Chi tiết biên nhận · ${detailInvoice.invoiceCode}`}
            compact
            onClose={() => setDetailInvoice(null)}
          >
            <div className="flex flex-col gap-[16px]">
              <dl className="flex flex-col gap-[8px] font-sans text-[13px]">
                <div className="flex justify-between gap-4 border-b border-white/[0.07] pb-[6px]">
                  <dt className="shrink-0 whitespace-nowrap text-text-muted">Học viên</dt>
                  <dd className="text-right font-medium text-text-primary">
                    {detailInvoice.memberName} ({detailInvoice.memberCode})
                  </dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-white/[0.07] pb-[6px]">
                  <dt className="shrink-0 whitespace-nowrap text-text-muted">Mã đơn</dt>
                  <dd className="whitespace-nowrap font-mono text-text-primary">
                    {orderCodes.get(detailInvoice.orderId) ?? detailInvoice.orderCode ?? 'Chưa xác định'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-white/[0.07] pb-[6px]">
                  <dt className="shrink-0 whitespace-nowrap text-text-muted">Nội dung</dt>
                  <dd className="text-right text-text-primary">{detailInvoice.itemDescription}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-white/[0.07] pb-[6px]">
                  <dt className="shrink-0 whitespace-nowrap text-text-muted">Số tiền</dt>
                  <dd className="whitespace-nowrap font-display text-[18px] font-bold tabular-nums text-brand-orange">
                    {formatVnd(detailInvoice.amount)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="shrink-0 whitespace-nowrap text-text-muted">Ngày phát hành</dt>
                  <dd className="whitespace-nowrap tabular-nums text-text-secondary">
                    {formatDateTimeVn(detailInvoice.issuedAt)}
                  </dd>
                </div>
              </dl>
              {canPrintReceipt && (
                <div className="flex justify-end gap-[10px]">
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={downloadingInvoiceId === detailInvoice.id}
                    loadingText="Đang tải PDF..."
                    onClick={() => {
                      void handleDownloadPdf(detailInvoice.id, detailInvoice)
                    }}
                  >
                    In / Tải PDF khổ A5
                  </Button>
                </div>
              )}
            </div>
          </ManagementDialog>
        )}

        {/* Adjust Invoice Modal (POST /api/invoices/{id}/adjust) */}
        {adjustTarget && (
          <AdjustInvoiceModal
            invoice={adjustTarget}
            onClose={() => setAdjustTarget(null)}
            onAdjusted={() => {
              void loadInvoices()
            }}
          />
        )}

        {/* Void Invoice Modal (POST /api/invoices/{id}/void) */}
        {voidTarget && (
          <ManagementDialog
            title={`Hủy biên nhận · ${voidTarget.invoiceCode}`}
            compact
            onClose={() => {
              if (!isVoiding) {
                setVoidTarget(null)
                setVoidError(null)
              }
            }}
          >
            <div className="flex flex-col gap-[16px]">
              <InlineBanner
                variant="warning"
                title="Nguyên tắc kế toán nội bộ"
                description="Hệ thống không xóa hay sửa biên nhận cũ mà tạo biên nhận hủy mới trỏ tới biên nhận gốc và ghi nhận vào nhật ký thao tác."
              />

              {voidError && (
                <p
                  role="alert"
                  className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3.5 py-2.5 font-sans text-[12.5px] font-medium text-rose-300"
                >
                  {voidError}
                </p>
              )}

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Lý do hủy biên nhận *
                </span>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={voidReason}
                  onChange={(e) => {
                    setVoidReason(e.target.value)
                    setVoidError(null)
                  }}
                  placeholder="Ví dụ: Ghi nhầm thông tin khách hàng, lập lại biên nhận mới..."
                  className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isVoiding}
                  onClick={() => {
                    setVoidTarget(null)
                    setVoidError(null)
                  }}
                >
                  Quay lại
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isVoiding}
                  loadingText="Đang phát hành biên nhận hủy..."
                  onClick={() => {
                    void handleConfirmVoid()
                  }}
                >
                  Xác nhận hủy biên nhận
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}
      </div>
    </ReceptionPortalLayout>
  )
}
