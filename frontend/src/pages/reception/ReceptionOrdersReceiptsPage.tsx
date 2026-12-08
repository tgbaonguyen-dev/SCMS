import { useCallback, useEffect, useState } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  downloadReceptionInvoicePdfApi,
  getReceptionInvoiceDetailApi,
  getReceptionInvoicesApi,
  getReceptionOrdersApi,
  voidReceptionInvoiceApi,
} from '@/features/payments/api/receptionBillingApi'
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
  const [activeTab, setActiveTab] = useState<'orders' | 'invoices'>(() =>
    initialTab === 'invoices' && canPrintReceipt ? 'invoices' : 'orders',
  )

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
  const [voidTarget, setVoidTarget] = useState<ReceptionInvoiceDto | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [isVoiding, setIsVoiding] = useState(false)
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<number | null>(null)

  const [errorMsg, setErrorMsg] = useState<string | null>(null)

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
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách biên nhận.')
        }
      } finally {
        if (!signal?.aborted) setIsLoadingInvoices(false)
      }
    },
    [canPrintReceipt, fromDate, toDate],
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

  const handleConfirmVoid = async () => {
    if (!voidTarget) return
    const reason = voidReason.trim()
    if (!reason) {
      setErrorMsg('Vui lòng nhập lý do hủy / điều chỉnh biên nhận.')
      return
    }
    setIsVoiding(true)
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
      setErrorMsg(err instanceof Error ? err.message : 'Không thể hủy biên nhận lúc này.')
    } finally {
      setIsVoiding(false)
    }
  }

  return (
    <ReceptionPortalLayout
      activeNav="orders"
      badgeText="ĐƠN HÀNG, THU TIỀN MẶT & BIÊN NHẬN"
      title="Đơn hàng & Biên nhận tại quầy"
      subtitle="Thu tiền mặt cho đơn chờ thanh toán (tự tính tiền thối và mở in PDF ngay), quản lý danh sách biên nhận nội bộ và phát hành biên nhận hủy theo nguyên tắc lưu vết đầy đủ."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Tabs & Filters */}
        <section className="flex flex-wrap items-end justify-between gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
          <div className="flex items-center gap-[8px]" role="tablist" aria-label="Quản lý quầy">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => setActiveTab('orders')}
              className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                activeTab === 'orders'
                  ? 'bg-brand-orange text-white'
                  : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              Đơn hàng ({ordersTotal})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'invoices'}
              onClick={() => setActiveTab('invoices')}
              className={`cursor-pointer rounded-[6px] px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                activeTab === 'invoices'
                  ? 'bg-brand-orange text-white'
                  : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              Biên nhận ({invoicesTotal})
            </button>
          </div>

          {activeTab === 'orders' ? (
            <div className="flex flex-wrap items-end gap-[10px]">
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Ngày tạo</span>
                <input
                  type="date"
                  value={orderDate}
                  onChange={(e) => { setOrderDate(e.target.value); setOrderPage(1) }}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Trạng thái</span>
                <select
                  value={orderStatus}
                  onChange={(e) => { setOrderStatus(e.target.value); setOrderPage(1) }}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ thanh toán</option>
                  <option value="PAID">Đã thanh toán</option>
                  <option value="NEEDS_REVIEW">Cần xử lý</option>
                  <option value="EXPIRED">Hết hạn</option>
                  <option value="CANCELLED">Đã hủy</option>
                  <option value="RESOLVED">Đã xử lý</option>
                </select>
              </label>
              <Button
                type="button"
                variant="secondary"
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
                <span>Từ ngày</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Đến ngày</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>
            </div>
          )}
        </section>

        {errorMsg && <InlineBanner variant="error" title="Thông báo lỗi" description={errorMsg} />}

        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          <section className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
            {isLoadingOrders ? (
              <p className="py-[28px] text-center font-sans text-[14px] text-text-muted">
                Đang tải danh sách đơn hàng...
              </p>
            ) : orders.length === 0 ? (
              <p className="py-[28px] text-center font-sans text-[14px] text-text-muted">
                Không có đơn hàng nào khớp bộ lọc hiện tại.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase tracking-[0.5px] text-text-muted">
                      <th className="py-[10px] pr-[12px]">Mã đơn</th>
                      <th className="py-[10px] px-[10px]">Học viên</th>
                      <th className="py-[10px] px-[10px]">Nội dung</th>
                      <th className="py-[10px] px-[10px]">Số tiền</th>
                      <th className="py-[10px] px-[10px]">Trạng thái</th>
                      <th className="py-[10px] pl-[10px] text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {orders.map((order) => {
                      const statusMeta = getEnumMeta(ORDER_STATUS_META, order.status)
                      return (
                        <tr key={order.id} className="hover:bg-bg-elevated/60">
                          <td className="py-[12px] pr-[12px]">
                              <button type="button" className="font-mono font-semibold text-brand-orange underline" onClick={() => onNavigate(`/reception/orders?orderId=${encodeURIComponent(order.id)}`)}>
                              {order.orderCode}
                              </button>
                            <p className="text-[11px] text-text-muted">
                              {formatDateTimeVn(order.createdAt)}
                            </p>
                          </td>
                          <td className="py-[12px] px-[10px]">
                            <p className="font-medium text-text-primary">{order.memberName}</p>
                            <p className="font-mono text-[11px] text-text-muted">
                              {order.memberCode}
                            </p>
                          </td>
                          <td className="py-[12px] px-[10px] text-text-secondary">
                            {order.itemName}
                          </td>
                          <td className="py-[12px] px-[10px] font-display text-[16px] font-bold text-text-primary">
                            {formatVnd(order.amount)}
                          </td>
                          <td className="py-[12px] px-[10px]">
                            <StatusDot tone={statusMeta.tone === 'neutral' ? 'muted' : statusMeta.tone} label={statusMeta.label} />
                            {order.invoiceCode && (
                              <p className="mt-[2px] font-mono text-[11px] text-text-muted">
                                BN: {order.invoiceCode}
                              </p>
                            )}
                          </td>
                          <td className="py-[12px] pl-[10px] text-right">
                            <div className="flex justify-end gap-[8px]">
                              {order.status === 'PENDING' && canCollectCash && (
                                <Button
                                  type="button"
                                  variant="primary"
                                  onClick={() => setCashModalOrder(order)}
                                >
                                  Thu tiền mặt
                                </Button>
                              )}
                              {order.status === 'PAID' && order.invoiceId && canPrintReceipt && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  isLoading={downloadingInvoiceId === order.invoiceId}
                                  loadingText="Đang tải..."
                                  onClick={() => {
                                    void handleDownloadPdf(order.invoiceId!)
                                  }}
                                >
                                  In biên nhận PDF
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'orders' && (ordersTotal > 50 || orderPage > 1) && <nav aria-label="Phân trang đơn hàng" className="flex items-center gap-3">
          <Button variant="secondary" disabled={isLoadingOrders || orderPage === 1} onClick={() => setOrderPage(orderPage - 1)}>Trang trước</Button>
          <span>Trang {orderPage}</span>
          <Button variant="secondary" disabled={isLoadingOrders || orderPage * 50 >= ordersTotal} onClick={() => setOrderPage(orderPage + 1)}>Trang sau</Button>
        </nav>}
        {/* TAB 2: INVOICES */}
        {activeTab === 'invoices' && (
          <section className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
            {isLoadingInvoices ? (
              <p className="py-[28px] text-center font-sans text-[14px] text-text-muted">
                Đang tải danh sách biên nhận...
              </p>
            ) : invoices.length === 0 ? (
              <p className="py-[28px] text-center font-sans text-[14px] text-text-muted">
                Chưa có biên nhận nào trong khoảng thời gian đã chọn.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase tracking-[0.5px] text-text-muted">
                      <th className="py-[10px] pr-[12px]">Mã biên nhận</th>
                      <th className="py-[10px] px-[10px]">Học viên</th>
                      <th className="py-[10px] px-[10px]">Nội dung / Đơn</th>
                      <th className="py-[10px] px-[10px]">Số tiền / PT</th>
                      <th className="py-[10px] px-[10px]">Trạng thái</th>
                      <th className="py-[10px] pl-[10px] text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {invoices.map((inv) => {
                      const statusMeta = getInvoiceStatusMeta(inv.status)
                      return (
                        <tr key={inv.id} className="hover:bg-bg-elevated/60">
                          <td className="py-[12px] pr-[12px]">
                            <p className="font-mono font-semibold text-brand-orange">
                              {inv.invoiceCode}
                            </p>
                            <p className="text-[11px] text-text-muted">
                              {formatDateTimeVn(inv.issuedAt)}
                            </p>
                          </td>
                          <td className="py-[12px] px-[10px]">
                            <p className="font-medium text-text-primary">{inv.memberName}</p>
                            <p className="font-mono text-[11px] text-text-muted">
                              {inv.memberCode}
                            </p>
                          </td>
                          <td className="py-[12px] px-[10px]">
                            <p className="text-text-primary">{inv.itemDescription}</p>
                            <p className="font-mono text-[11px] text-text-muted">
                              Đơn {inv.orderCode}
                              {inv.originalInvoiceCode ? ` · Gốc ${inv.originalInvoiceCode}` : ''}
                            </p>
                          </td>
                          <td className="py-[12px] px-[10px]">
                            <p className="font-display text-[16px] font-bold text-text-primary">
                              {formatVnd(inv.amount)}
                            </p>
                            <p className="text-[11px] text-text-muted">
                              {getEnumMeta(PAYMENT_METHOD_META, inv.paymentMethod, '—').label}
                            </p>
                          </td>
                          <td className="py-[12px] px-[10px]">
                            <StatusDot tone={statusMeta.tone} label={statusMeta.label} />
                            {inv.voidReason && (
                              <p className="mt-[2px] text-[11px] text-rose-300">
                                Lý do: {inv.voidReason}
                              </p>
                            )}
                          </td>
                          <td className="py-[12px] pl-[10px] text-right">
                            <div className="flex justify-end gap-[8px]">
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                  void handleViewInvoiceDetail(inv)
                                }}
                              >
                                Chi tiết
                              </Button>
                              {canPrintReceipt && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  isLoading={downloadingInvoiceId === inv.id}
                                  loadingText="Đang tải..."
                                  onClick={() => {
                                    void handleDownloadPdf(inv.id, inv)
                                  }}
                                >
                                  Tải PDF
                                </Button>
                              )}
                              {inv.status === 'ISSUED' && canVoidReceipt && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  onClick={() => {
                                    setVoidTarget(inv)
                                    setVoidReason('')
                                    setErrorMsg(null)
                                  }}
                                >
                                  Hủy biên nhận
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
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
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex w-full max-w-[520px] flex-col gap-[16px] rounded-[8px] border border-border-strong bg-bg-surface p-[24px]">
              <div className="flex items-start justify-between border-b border-border-default pb-[12px]">
                <div>
                  <p className="font-mono text-[12px] font-semibold text-brand-orange">
                    {detailInvoice.invoiceCode}
                  </p>
                  <h2 className="mt-[2px] font-display text-[20px] font-bold uppercase text-text-primary">
                    Chi tiết biên nhận nội bộ
                  </h2>
                </div>
                <Button type="button" variant="secondary" onClick={() => setDetailInvoice(null)}>
                  Đóng
                </Button>
              </div>
              <dl className="flex flex-col gap-[8px] font-sans text-[13px]">
                <div className="flex justify-between gap-4 border-b border-border-default pb-[6px]">
                  <dt className="text-text-muted">Học viên</dt>
                  <dd className="font-medium text-text-primary">
                    {detailInvoice.memberName} ({detailInvoice.memberCode})
                  </dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-border-default pb-[6px]">
                  <dt className="text-text-muted">Mã đơn</dt>
                  <dd className="font-mono text-text-primary">{detailInvoice.orderCode}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-border-default pb-[6px]">
                  <dt className="text-text-muted">Nội dung</dt>
                  <dd className="text-right text-text-primary">{detailInvoice.itemDescription}</dd>
                </div>
                <div className="flex justify-between gap-4 border-b border-border-default pb-[6px]">
                  <dt className="text-text-muted">Số tiền</dt>
                  <dd className="font-display text-[18px] font-bold text-brand-orange">
                    {formatVnd(detailInvoice.amount)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-text-muted">Ngày phát hành</dt>
                  <dd className="text-text-secondary">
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
                    IN / TẢI PDF KHỔ A5
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Void Invoice Modal (POST /api/invoices/{id}/void) */}
        {voidTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex w-full max-w-[520px] flex-col gap-[16px] rounded-[8px] border border-border-strong bg-bg-surface p-[24px]">
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.6px] text-rose-400">
                  HỦY / ĐIỀU CHỈNH BIÊN NHẬN
                </p>
                <h2 className="mt-[4px] font-display text-[20px] font-bold uppercase text-text-primary">
                  Phát hành biên nhận hủy cho {voidTarget.invoiceCode}
                </h2>
              </div>

              <InlineBanner
                variant="warning"
                title="Nguyên tắc kế toán nội bộ"
                description="Hệ thống không xóa hay sửa biên nhận cũ mà tạo biên nhận hủy mới trỏ tới biên nhận gốc và ghi nhận vào nhật ký thao tác."
              />

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                  Lý do hủy / điều chỉnh *
                </span>
                <textarea
                  rows={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Ví dụ: Ghi nhầm thông tin khách hàng, lập lại biên nhận mới..."
                  className="rounded-[6px] border border-border-strong bg-bg-elevated p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isVoiding}
                  onClick={() => setVoidTarget(null)}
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
                  XÁC NHẬN HỦY BIÊN NHẬN
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ReceptionPortalLayout>
  )
}
