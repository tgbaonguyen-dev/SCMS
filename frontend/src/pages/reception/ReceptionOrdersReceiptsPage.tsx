import { filterPanel, filterTabs, filterTab } from '@/components/ui/PortalFilters'
import { BillingFilters } from '@/features/payments/components/BillingFilters'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { ManagementPagination } from '@/components/management/ManagementTable'
import { useCallback, useEffect, useState } from 'react'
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
  getReceptionInvoiceDetailApi,
  getReceptionInvoicesApi,
  getReceptionOrdersApi,
  voidReceptionInvoiceApi,
} from '@/features/payments/api/receptionBillingApi'
import { AdjustInvoiceModal } from '@/features/payments/components/AdjustInvoiceModal'
import { CashCollectionModal } from '@/features/payments/components/CashCollectionModal'
import type {
  ReceptionInvoiceDto,
  ReceptionOrderDto,
} from '@/features/payments/types/receptionBilling.types'
import { useListState } from '@/hooks/useListState'
import { useToast } from '@/hooks/useToast'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn, formatDateVn, todayIso } from '@/utils/date'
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
  const [orderFilters, setOrderFilters] = useListState({
    orderDate: '', orderStatus: '', orderPage: 1, orderKeyword: '',
  })
  const { orderDate, orderStatus, orderPage, orderKeyword } = orderFilters
  const [orderDraft, setOrderDraft] = useState(orderKeyword)
  const [invoiceDraft, setInvoiceDraft] = useState('')
  const [invoiceKeyword, setInvoiceKeyword] = useState('')
  const [invalidFrom, setInvalidFrom] = useState(false)
  const [invalidTo, setInvalidTo] = useState(false)
  const [invalidDate, setInvalidDate] = useState(false)
  const [dateKey, setDateKey] = useState(0)
  const [orders, setOrders] = useState<ReceptionOrderDto[]>([])
  const [ordersTotal, setOrdersTotal] = useState(0)
  const [isLoadingOrders, setIsLoadingOrders] = useState(true)
  const [cashModalOrder, setCashModalOrder] = useState<ReceptionOrderDto | null>(null)

  // Invoices state
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [invoicePage, setInvoicePage] = useState(1)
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

  // A void receipt can be on an earlier page than the original it references.
  const [voidedOriginalIds, setVoidedOriginalIds] = useState(() => new Set<number>())

  const showInvoiceStatusColumn = invoices.some(inv => inv.status !== 'ISSUED' || voidedOriginalIds.has(inv.id))
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const showOrderActions = orders.some(order =>
    (order.status === 'PENDING' && canCollectCash) ||
    (order.status === 'PAID' && order.invoiceId && canPrintReceipt),
  )

  const loadOrders = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoadingOrders(true)
      setErrorMsg(null)
      try {
        const res = await getReceptionOrdersApi(
          {
            keyword: orderKeyword || undefined,
            date: orderDate || undefined,
            status: orderStatus || undefined,
            page: orderPage,
            pageSize: MANAGEMENT_PAGE_SIZE,
          },
          signal,
        )
        if (!signal?.aborted) {
          setOrders(res.items ?? [])
          setOrdersTotal(res.totalCount ?? 0)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setOrders([])
          setOrdersTotal(0)
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách đơn hàng.')
        }
      } finally {
        if (!signal?.aborted) setIsLoadingOrders(false)
      }
    },
    [orderKeyword, orderDate, orderStatus, orderPage, setOrders, setOrdersTotal, setErrorMsg, setIsLoadingOrders],
  )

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
            keyword: invoiceKeyword || undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            page: invoicePage,
            pageSize: MANAGEMENT_PAGE_SIZE,
          },
          signal,
        )
        if (!signal?.aborted) {
          const voids = res.items.filter(item => item.status === 'VOID' && item.originalId != null)
          if (voids.length) {
            setVoidedOriginalIds(previous => {
              const ids = new Set(previous)
              for (const item of voids) ids.add(Number(item.originalId))
              return ids
            })
          }
          setInvoices(res.items ?? [])
          setInvoicesTotal(res.totalCount ?? 0)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách biên nhận.')
        }
      } finally {
        if (!signal?.aborted) setIsLoadingInvoices(false)
      }
    },
    [canPrintReceipt, invoiceKeyword, fromDate, toDate, invoicePage, setInvoices, setInvoicesTotal, setIsLoadingInvoices, setErrorMsg, setVoidedOriginalIds],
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
      setErrorMsg(null)
      const fresh = await getReceptionInvoiceDetailApi(inv.id)
      setDetailInvoice(fresh)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được chi tiết biên nhận.')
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
      setVoidedOriginalIds(previous => new Set(previous).add(voidTarget.id))
      showToast({
        variant: 'success',
        title: `Đã tạo biên nhận hủy ${voided.invoiceCode}`,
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

  const showingOrders = activeTab === 'orders'
  const invalidRange = invalidFrom || invalidTo || Boolean(fromDate && toDate && fromDate > toDate)
  const hasFilters = showingOrders
    ? Boolean(orderDate || orderStatus || orderDraft || orderKeyword || invalidDate)
    : Boolean(fromDate || toDate || invoiceKeyword || invoiceDraft || invalidRange)

  function resetFilters() {
    setDateKey(key => key + 1)
    setErrorMsg(null)
    if (showingOrders) {
      setInvalidDate(false)
      setOrderDraft('')
      setOrderFilters({ orderDate: '', orderStatus: '', orderPage: 1, orderKeyword: '' })
    } else {
      setInvalidFrom(false)
      setInvalidTo(false)
      setFromDate('')
      setToDate('')
      setInvoiceDraft('')
      setInvoiceKeyword('')
      setInvoicePage(1)
    }
  }

  return (
    <ReceptionPortalLayout
      activeNav="orders"
      title="Đơn hàng & Biên nhận"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Tabs & Filters */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className={filterPanel}
        >
          <section className="flex flex-wrap items-center justify-between gap-3">
            <div className={filterTabs} role="tablist" aria-label="Quản lý quầy">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'orders'}
                data-testid="orders-tab"
                onClick={() => { setInvalidFrom(false); setInvalidTo(false); setActiveTab('orders') }}
                className={filterTab}
              >
                Đơn hàng
              </button>
              {canPrintReceipt && (
              <button
                type="button"
                role="tab"
                data-testid="invoice-tab"
                aria-selected={activeTab === 'invoices'}
                onClick={() => { setInvalidDate(false); setActiveTab('invoices') }}
                className={filterTab}
              >
                Biên nhận
              </button>
              )}
            </div>

            {!(showingOrders ? invalidDate : invalidRange) && (
              <span className="text-[13px] tabular-nums text-text-secondary">
                <AnimatedNumber value={showingOrders ? ordersTotal : invoicesTotal} /> {showingOrders ? 'đơn hàng' : 'biên nhận'}
              </span>
            )}
          </section>
          <BillingFilters
            label={showingOrders ? 'Tìm đơn hàng' : 'Tìm biên nhận'}
            placeholder={showingOrders ? 'Mã đơn, học viên, email, SĐT' : 'Mã biên nhận, mã đơn, học viên, email, SĐT'}
            maxLength={50}
            keyword={showingOrders ? orderDraft : invoiceDraft}
            onChange={showingOrders ? setOrderDraft : setInvoiceDraft}
            hasFilters={hasFilters}
            onReset={resetFilters}
            onSubmit={event => {
              event.preventDefault()
              if (showingOrders) {
                setOrderFilters({ ...orderFilters, orderKeyword: orderDraft.trim(), orderPage: 1 })
              } else {
                setInvoiceKeyword(invoiceDraft.trim())
                setInvoicePage(1)
              }
            }}
          >
            {showingOrders ? (
              <>
                <label className="grid gap-1.5 text-xs text-text-secondary">
                  Ngày tạo
                  <DatePicker key={dateKey} value={orderDate} onInvalidChange={setInvalidDate}
                    onChange={e => setOrderFilters({ ...orderFilters, orderDate: e.target.value, orderPage: 1 })} />
                </label>
                <label className="grid gap-1.5 text-xs text-text-secondary">
                  Trạng thái
                  <Select value={orderStatus} aria-label="Trạng thái" className="h-10 min-w-40 text-[13px]"
                    onChange={e => setOrderFilters({ ...orderFilters, orderStatus: e.target.value, orderPage: 1 })}>
                    <option value="">Tất cả trạng thái</option>
                    <option value="PENDING">Chờ thanh toán</option>
                    <option value="PAID">Đã thanh toán</option>
                    <option value="NEEDS_REVIEW">{ORDER_STATUS_META.NEEDS_REVIEW.label}</option>
                    <option value="EXPIRED">Hết hạn</option>
                    <option value="CANCELLED">Đã hủy</option>
                    <option value="RESOLVED">Đã xử lý</option>
                  </Select>
                </label>
                <Button type="button" variant="secondary" onClick={() => {
                  setInvalidDate(false)
                  setDateKey(key => key + 1)
                  setOrderFilters({ ...orderFilters, orderDate: todayIso(), orderPage: 1 })
                }}>Hôm nay</Button>
              </>
            ) : (
              <>
                <label className="grid gap-1.5 text-xs text-text-secondary">
                  Từ ngày
                  <DatePicker key={`from-${dateKey}`} value={fromDate} onInvalidChange={setInvalidFrom}
                    onChange={e => { setFromDate(e.target.value); setInvoicePage(1) }} />
                </label>
                <label className="grid gap-1.5 text-xs text-text-secondary">
                  Đến ngày
                  <DatePicker key={`to-${dateKey}`} value={toDate} onInvalidChange={setInvalidTo}
                    onChange={e => { setToDate(e.target.value); setInvoicePage(1) }} />
                </label>
              </>
            )}
          </BillingFilters>
        </motion.div>

        {errorMsg && <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />}

        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          invalidDate ? null : isLoadingOrders ? (
            <TableCardSkeleton columns={showOrderActions ? 7 : 6} rows={5} label="Đang tải danh sách đơn hàng..." />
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
                  <table aria-label="Đơn hàng" className="pin-code w-full border-collapse text-left">
                    <thead className="border-b border-white/[0.08] bg-[#121318]/90 text-[12px] font-medium text-text-muted">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Mã đơn</th>
                        <th>Ngày tạo</th>
                        <th>Học viên</th>
                        <th>Nội dung</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Số tiền</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                        {showOrderActions && (
                          <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Thao tác</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {orders.map((order) => {
                        const statusMeta = getEnumMeta(ORDER_STATUS_META, order.status)
                        return (
                          <tr key={order.id} className="h-[54px] transition-colors hover:bg-white/[0.03]">
                            <td className="whitespace-nowrap px-4 py-3">
                              <button
                                type="button"
                                data-testid={`desk-order-${order.id}`}
                                className="cursor-pointer font-medium hover:text-brand-orange"
                                onClick={() => onNavigate(`/reception/orders?orderId=${encodeURIComponent(order.id)}`)}
                              >
                                {order.orderCode}
                              </button>
                            </td>
                            <td className="whitespace-nowrap">{formatDateVn(order.createdAt)}</td>
                            <td className="whitespace-nowrap">{order.memberName}</td>
                            <td className="min-w-36 max-w-72 wrap-anywhere">
                              {order.itemName && order.itemName !== order.orderCode ? order.itemName : '—'}
                            </td>
                            <td className="whitespace-nowrap text-right font-medium">
                              {formatVnd(order.amount)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusDot
                                tone={statusMeta.tone === 'neutral' ? 'muted' : statusMeta.tone}
                                label={statusMeta.label}
                                className="whitespace-nowrap"
                              />
                            </td>
                            {showOrderActions && (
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
                                  {order.status === 'PAID' && order.invoiceId && canPrintReceipt && (
                                    <TableIconAction
                                      label="In biên nhận PDF"
                                      aria-label="In biên nhận PDF"
                                      disabled={downloadingInvoiceId === order.invoiceId}
                                      icon={<Printer className="h-4 w-4" aria-hidden="true" />}
                                      onClick={() => {
                                        void handleDownloadPdf(order.invoiceId!)
                                      }}
                                    />
                                  )}
                                </TableActionGroup>
                              </td>
                            )}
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

        {activeTab === 'orders' && !invalidDate && !isLoadingOrders && (ordersTotal > 0 || orderPage > 1) && (
          <nav aria-label="Phân trang đơn hàng">
            <ManagementPagination page={orderPage} totalCount={ordersTotal} onPage={orderPage => setOrderFilters({ ...orderFilters, orderPage })} />
          </nav>
        )}
        {/* TAB 2: INVOICES */}
        {activeTab === 'invoices' && !invalidRange && (
          isLoadingInvoices ? (
            <TableCardSkeleton
              columns={showInvoiceStatusColumn ? 7 : 6}
              rows={5}
              label="Đang tải danh sách biên nhận..."
            />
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
                  Không có biên nhận nào khớp bộ lọc.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table aria-label="Biên nhận" className="pin-code w-full border-collapse text-left">
                    <thead className="border-b border-white/[0.08] bg-[#121318]/90 text-[12px] font-medium text-text-muted">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Mã biên nhận</th>
                        <th>Ngày lập</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Nội dung</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Số tiền</th>
                        {showInvoiceStatusColumn && (
                          <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                        )}
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {invoices.map((inv) => {
                        const statusMeta = voidedOriginalIds.has(inv.id)
                          ? { tone: 'danger' as const, label: 'Đã hủy' }
                          : getInvoiceStatusMeta(inv.status)
                        return (
                          <tr key={inv.id} className="transition-colors hover:bg-white/[0.03]">
                            <td className="whitespace-nowrap px-4 py-3">
                              {inv.invoiceCode}
                            </td>
                            <td className="whitespace-nowrap">{formatDateVn(inv.issuedAt)}</td>
                            <td className="whitespace-nowrap">{inv.memberName}</td>
                            <td className="min-w-36 max-w-72 wrap-anywhere">{inv.itemDescription}</td>
                            <td className="whitespace-nowrap text-right font-medium">{formatVnd(inv.amount)}</td>
                            {showInvoiceStatusColumn && (
                              <td className="px-4 py-3">
                                <StatusDot
                                  tone={statusMeta.tone}
                                  label={statusMeta.label}
                                  className="whitespace-nowrap"
                                />
                              </td>
                            )}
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

        {activeTab === 'invoices' && !invalidRange && !isLoadingInvoices && (invoicesTotal > 0 || invoicePage > 1) && (
          <nav aria-label="Phân trang biên nhận">
            <ManagementPagination page={invoicePage} totalCount={invoicesTotal} onPage={setInvoicePage} />
          </nav>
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
                  <dd className="whitespace-nowrap tabular-nums text-text-primary">{detailInvoice.orderCode}</dd>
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
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">Phương thức</dt>
                  <dd>{getEnumMeta(PAYMENT_METHOD_META, detailInvoice.paymentMethod, '—').label}</dd>
                </div>
                {detailInvoice.originalInvoiceCode && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-text-muted">Biên nhận gốc</dt>
                    <dd>{detailInvoice.originalInvoiceCode}</dd>
                  </div>
                )}
                {detailInvoice.voidReason && (
                  <div className="flex justify-between gap-4">
                    <dt className="shrink-0 text-text-muted">Lý do</dt>
                    <dd className="wrap-anywhere text-right">{detailInvoice.voidReason}</dd>
                  </div>
                )}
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
