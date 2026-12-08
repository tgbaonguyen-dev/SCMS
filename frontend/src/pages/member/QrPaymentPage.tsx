import { useCallback, useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import vietqrSampleSvg from '@/assets/icons/vietqr-sample.svg'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { reportAccessDenied } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  createOrderQrApi,
  getMyOrdersApi,
  getOrderDetailApi,
  mapOrderDtoToUi,
} from '@/features/payments/api/paymentsApi'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import {
  ORDER_STATUS,
  ORDER_TYPE,
  type PaymentOrder,
} from '@/features/payments/types/payment.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatMmSs } from '@/utils/format'

export interface QrPaymentPageProps {
  orderId?: string
  membershipOnly?: boolean
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const POLL_INTERVAL_MS = 3000

/**
 * Screen: M06 · Thanh toán VietQR 15 phút (Pending, Paid, Expired 15m, Anomaly)
 * UC35, BR-4, NFR-12 — Wired directly to GET /api/orders/{id} with 3s polling.
 */
export function QrPaymentPage({ orderId, membershipOnly, onNavigate, onLoggedOut }: QrPaymentPageProps) {
  const { orders, cancelPendingOrder, simulateOrderExpired, refreshPortalData } = useMemberPortal()
  const { showToast } = useToast()

  const useMockPayments = env.useMockApi || env.useMockPayments

  const resolvedOrderId =
    orderId ||
    new URLSearchParams(window.location.search).get('orderId')

  const eligibleOrders = membershipOnly
    ? orders.filter(item => item.orderType === ORDER_TYPE.Membership)
    : orders
  const mockOrder =
    (resolvedOrderId ? eligibleOrders.find((item) => item.id === resolvedOrderId) : undefined) ??
    eligibleOrders.find((item) => item.status === ORDER_STATUS.Pending) ??
    (membershipOnly ? null : orders[0]) ??
    null

  const [apiOrder, setApiOrder] = useState<PaymentOrder | null>(null)
  const order = useMockPayments ? mockOrder : (apiOrder && (!resolvedOrderId || apiOrder.id === resolvedOrderId) ? apiOrder : null)

  const [isLoading, setIsLoading] = useState<boolean>(!useMockPayments && !order)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = () => {
    setIsLoading(true)
    setAttempt(value => value + 1)
  }
  const [isCancelling, setIsCancelling] = useState(false)
  const prevStatusRef = useRef<PaymentOrder['status'] | null>(order?.status ?? null)

  const fetchOrder = useCallback(
    async (signal?: AbortSignal, currentOrderId = resolvedOrderId, createQr = true) => {
      if (useMockPayments) return
      try {
        let dto = currentOrderId
          ? await getOrderDetailApi(currentOrderId, signal)
          : (await getMyOrdersApi({ status: 'PENDING', orderType: membershipOnly ? 'MEMBERSHIP' : undefined, pageSize: 1 }, signal)).items[0]
        if (createQr && dto?.status === 'PENDING' && !dto.qrContent && Date.parse(dto.expiresAt) > Date.now()) {
          try {
            dto = { ...dto, ...await createOrderQrApi(dto.id, signal) }
          } catch (error) {
            if (!signal?.aborted) {
              if (reportAccessDenied(error)) return
              setApiOrder(mapOrderDtoToUi(dto))
              setQrError(error instanceof ApiError && error.status === 429
                ? error.message
                : 'Đơn vẫn đang chờ thanh toán. Bạn có thể thử lại trước khi đơn hết hạn.')
              setErrorMsg(null)
            }
            return
          }
        }
        if (!signal?.aborted) {
          setQrError(null)
          setApiOrder(dto ? mapOrderDtoToUi(dto) : null)
          setErrorMsg(null)
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (reportAccessDenied(err)) return
          setErrorMsg(
            err instanceof Error ? err.message : 'Không thể tải thông tin đơn thanh toán.',
          )
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [resolvedOrderId, membershipOnly, useMockPayments],
  )

  // Initial fetch on mount / when orderId changes (real API mode)
  useEffect(() => {
    if (useMockPayments) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void fetchOrder(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [fetchOrder, useMockPayments, attempt])

  const currentId = order?.id
  const isPending = order?.status === ORDER_STATUS.Pending
  const { secondsLeft, isExpired } = useOrderCountdown(order?.expiresAtMs, isPending)

  // Auto-transition UI to Expired immediately when 15-minute countdown reaches 00:00 (BR-4 AC)
  const effectiveStatus =
    order && isPending && isExpired ? ORDER_STATUS.Expired : order?.status

  // Notify user once when webhook updates status from Pending -> Paid and refresh portal data
  useEffect(() => {
    if (!order) return
    if (
      prevStatusRef.current === ORDER_STATUS.Pending &&
      order.status === ORDER_STATUS.Paid
    ) {
      void refreshPortalData()
      showToast({
        variant: 'success',
        title: 'Thanh toán thành công',
        description: `Đơn ${order.orderCode} đã được xác nhận tự động qua VietQR.`,
      })
    }
    prevStatusRef.current = order.status
  }, [order, refreshPortalData, showToast])

  // Sync one last time when countdown hits 00:00
  useEffect(() => {
    if (!currentId || !isPending || !isExpired) return
    if (useMockPayments) {
      simulateOrderExpired(currentId)
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void fetchOrder(controller.signal, currentId, false)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [fetchOrder, isExpired, isPending, currentId, simulateOrderExpired, useMockPayments])

  // Real-time polling GET /api/orders/{id} every 3 seconds while Pending (UC35, NFR-12)
  useEffect(() => {
    if (useMockPayments || !currentId || !isPending || isExpired || qrError) return

    const controller = new AbortController()
    const pollTimer = window.setInterval(() => {
      void fetchOrder(controller.signal, currentId, false)
    }, POLL_INTERVAL_MS)

    return () => { controller.abort(); window.clearInterval(pollTimer) }
  }, [fetchOrder, isExpired, isPending, currentId, useMockPayments, qrError])

  const handleCopyText = (label: string, value: string) => {
    void navigator.clipboard?.writeText(value)
    showToast({
      variant: 'success',
      title: `Đã sao chép ${label}`,
      description: value,
    })
  }

  const handleCancelOrder = async () => {
    if (!order) return
    setIsCancelling(true)
    try {
      const result = await cancelPendingOrder(order)
      if (result.ok) {
        showToast({
          variant: 'info',
          title: 'Đã hủy đơn thanh toán',
          description: `Đã hủy đơn ${order.orderCode}.`,
        })
        onNavigate(
          order.orderType === ORDER_TYPE.Membership
            ? ROUTES.MEMBER.MEMBERSHIPS
            : ROUTES.MEMBER.SCHEDULE,
        )
      } else if (result.error) {
        showToast({
          variant: 'error',
          title: 'Không thể hủy đơn',
          description: result.error,
        })
      }
    } finally {
      setIsCancelling(false)
    }
  }

  if (isLoading) {
    return (
      <MemberPortalLayout
        activeNav="memberships"
        title="THANH TOÁN VIETQR"
        subtitle="Đang tải thông tin đơn thanh toán và mã VietQR..."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        <div className="rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] font-sans text-[14px] text-text-secondary">
          Đang kết nối máy chủ thanh toán...
        </div>
      </MemberPortalLayout>
    )
  }

  if (!order) {
    return (
      <MemberPortalLayout
        activeNav="memberships"
        title="THANH TOÁN VIETQR"
        subtitle={errorMsg ? "Kiểm tra thông tin đơn thanh toán." : "Không tìm thấy đơn hàng nào đang chờ thanh toán."}
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        <div className="flex flex-col items-start gap-4 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px]">
          {errorMsg ? (
            <InlineBanner variant="error" title="Không tải được đơn hàng" description={errorMsg} actionLabel="Thử lại" onAction={retry} />
          ) : (
            <>
              <p className="font-sans text-[14px] text-text-secondary">
                Bạn chưa có đơn thanh toán nào đang chờ. Hãy chọn gói thành viên hoặc lớp học để tạo đơn
                mới.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button type="button" onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}>
                  MUA GÓI THÀNH VIÊN
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
                >
                  KHÁM PHÁ LỚP HỌC
                </Button>
              </div>
            </>
          )}
        </div>
      </MemberPortalLayout>
    )
  }

  return (
    <MemberPortalLayout
      activeNav={order.orderType === ORDER_TYPE.Membership ? 'memberships' : 'schedule'}
      title="THANH TOÁN VIETQR"
      subtitle="Quét mã QR bằng ứng dụng ngân hàng. Hệ thống tự động kiểm tra và xác nhận ngay khi tiền về."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {errorMsg && (
        <InlineBanner
          variant="warning"
          title="Đang tạm gián đoạn kết nối kiểm tra trạng thái"
          description={errorMsg}
        />
      )}

      {qrError && effectiveStatus === ORDER_STATUS.Pending && (
        <InlineBanner
          variant="error"
          title="Chưa tạo được mã VietQR"
          description={qrError}
          actionLabel="Thử tạo lại mã QR"
          onAction={retry}
        />
      )}

      {/* STATE 1: PENDING (UC35 — 15-minute countdown, NO refresh QR button per BR-4) */}
      {effectiveStatus === ORDER_STATUS.Pending && (
        <section className="flex flex-col gap-[20px]">
          <div className="flex flex-col items-center gap-[32px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-6 py-8 backdrop-blur-[8px] lg:flex-row lg:px-[40px] lg:py-[36px]">
            {/* White QR Matrix Box */}
            <div className="flex h-[290px] w-[260px] shrink-0 flex-col items-center justify-center gap-[10px] rounded-[4px] bg-white p-[24px]">
              {order.qrContent ? (
                <QRCodeSVG role="img" aria-label={`Mã VietQR cho đơn ${order.orderCode}`} value={order.qrContent} size={190} marginSize={4} />
              ) : order.qrCodeUrl ? (
                <img
                  src={order.qrCodeUrl}
                  alt={`Mã VietQR cho đơn ${order.orderCode}`}
                  width={190}
                  height={190}
                  className="block shrink-0 object-contain"
                />
              ) : env.useMockApi ? (
                <img
                  src={vietqrSampleSvg}
                  alt={`Mã VietQR mẫu cho đơn ${order.orderCode}`}
                  width={190}
                  height={190}
                  className="block shrink-0 object-contain"
                />
              ) : (
                <div className="flex h-[190px] w-[190px] flex-col items-center justify-center rounded-[4px] border border-dashed border-neutral-400 bg-neutral-100 p-3 text-center">
                  <span className="font-sans text-[12px] font-semibold text-neutral-700">
                    Mã QR chưa sẵn sàng
                  </span>
                  <span className="mt-1 font-sans text-[11px] text-neutral-500">
                    Bạn có thể chuyển khoản thủ công bằng thông tin bên cạnh.
                  </span>
                </div>
              )}
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-inverse">
                VIETQR · NAPAS 24/7
              </p>
            </div>

            {/* Right QR Details */}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-[16px]">
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <StatusDot tone="orange" label="Đang chờ thanh toán (tự động kiểm tra mỗi 3 giây)" />
                <p className="font-display text-[22px] font-bold leading-[1.25] text-brand-orange">
                  HẾT HẠN SAU {formatMmSs(secondsLeft)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <p className="font-display text-[36px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
                  {formatVnd(order.amountVnd)}
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyText('số tiền', String(order.amountVnd))}
                  className="cursor-pointer rounded-[3px] border border-border-strong px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.36px] text-brand-orange transition-colors hover:border-brand-orange"
                >
                  Sao chép số tiền
                </button>
              </div>

              <div className="flex flex-col gap-[2px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
                  Đơn hàng
                </span>
                <p className="font-sans text-[14px] text-text-primary">
                  #{order.orderCode} · {order.itemName}
                </p>
              </div>

              <div className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
                  Ngân hàng thụ hưởng
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="font-sans text-[14px] text-text-primary">
                    {[order.bankName, order.bankAccountNumber, order.bankAccountName]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </p>
                  {order.bankAccountNumber && (
                    <button
                      type="button"
                      onClick={() => handleCopyText('số tài khoản', order.bankAccountNumber)}
                      className="cursor-pointer rounded-[3px] border border-border-strong px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.36px] text-brand-orange transition-colors hover:border-brand-orange"
                    >
                      Sao chép STK
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-[4px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
                  Nội dung chuyển khoản
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="font-sans text-[14px] font-semibold text-text-primary">
                    {order.transferContent}{' '}
                    <span className="font-normal text-text-secondary">
                      (không sửa nội dung để tự động xác nhận)
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopyText('nội dung chuyển khoản', order.transferContent)}
                    className="cursor-pointer rounded-[3px] border border-border-strong px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.36px] text-brand-orange transition-colors hover:border-brand-orange"
                  >
                    Sao chép
                  </button>
                </div>
              </div>

              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
                Mã QR chỉ có hiệu lực 15 phút và không làm mới. Nếu quá hạn, vui lòng tạo lại
                đơn mới.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  isLoading={isCancelling}
                  loadingText="ĐANG HỦY ĐƠN..."
                  onClick={() => {
                    void handleCancelOrder()
                  }}
                >
                  HỦY ĐƠN CHƯA THANH TOÁN
                </Button>
              </div>
            </div>
          </div>
        </section>
      )}

      {effectiveStatus === ORDER_STATUS.Cancelled && order.orderType === ORDER_TYPE.Membership && (
        <InlineBanner
          variant="info"
          title="Đơn mua gói đã hủy"
          description={`Đơn ${order.orderCode} đã đóng. Bạn có thể chọn mua gói mới.`}
          actionLabel="Quay lại gói của tôi"
          onAction={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
        />
      )}

      {/* STATE 2: PAID SUCCESS */}
      {effectiveStatus === ORDER_STATUS.Paid && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-[22px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[32px] backdrop-blur-[8px] sm:p-[40px]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[16px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="success" label="ĐÃ THANH TOÁN" />
          </div>

          <div className="flex flex-col gap-[6px]">
            <h2 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary">
              THANH TOÁN THÀNH CÔNG
            </h2>
            <p className="font-sans text-[13px] leading-[1.45] text-text-secondary">
              Hệ thống đã xác nhận giao dịch VietQR tự động và kích hoạt {order.itemName}.
            </p>
          </div>

          <div className="flex w-full flex-col gap-[10px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[20px] font-sans text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Mã đơn hàng</span>
              <span className="font-semibold text-text-primary">#{order.orderCode}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Sản phẩm</span>
              <span className="text-right font-semibold text-text-primary">{order.itemName}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Số tiền đã thanh toán</span>
              <span className="font-semibold text-status-success">
                {formatVnd(order.amountVnd)} (VietQR{order.bankName && ` · ${order.bankName}`})
              </span>
            </div>
            {order.receiptCode && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-text-muted">Biên nhận thanh toán</span>
                <span className="text-right font-semibold text-text-secondary">
                  #{order.receiptCode} (Đã lưu tại mục Biên nhận)
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-[12px]">
            <Button
              type="button"
              variant="primary"
              onClick={() =>
                onNavigate(
                  order.orderType === ORDER_TYPE.Membership
                    ? ROUTES.MEMBER.MEMBERSHIPS
                    : ROUTES.MEMBER.SCHEDULE,
                )
              }
            >
              {order.orderType === ORDER_TYPE.Membership
                ? 'XEM GÓI CỦA TÔI'
                : 'XEM LỊCH HỌC CỦA TÔI'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.MEMBER.RECEIPTS)}
            >
              TẢI BIÊN NHẬN PDF
            </Button>
          </div>
        </section>
      )}

      {/* STATE 3: EXPIRED 15 MIN */}
      {effectiveStatus === ORDER_STATUS.Expired && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-[22px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[32px] backdrop-blur-[8px] sm:p-[40px]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[16px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="warning" label="ĐƠN HẾT HẠN · 00:00" />
          </div>

          <div className="flex flex-col gap-[6px]">
            <h2 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary">
              MÃ THANH TOÁN ĐÃ HẾT HẠN
            </h2>
            <p className="font-sans text-[13px] leading-[1.45] text-text-secondary">
              Đơn thanh toán chỉ có hiệu lực trong 15 phút và không thể gia hạn mã QR cũ. Vui lòng
              không chuyển khoản vào mã này.
            </p>
          </div>

          <div className="flex w-full flex-col items-center gap-[24px] sm:flex-row">
            <div className="flex h-[180px] w-[180px] shrink-0 flex-col items-center justify-center gap-[6px] rounded-[4px] border border-[#2b3038] bg-[#23272e]">
              <span className="font-display text-[28px] font-bold text-status-warning">00:00</span>
              <span className="font-sans text-[12px] font-semibold text-text-muted">
                MÃ QR ĐÃ KHÓA
              </span>
            </div>
            <div className="flex flex-col gap-[10px]">
              <p className="font-sans text-[14px] font-semibold text-text-primary">
                Đơn #{order.orderCode} · {order.itemName} ({formatVnd(order.amountVnd)})
              </p>
              <p className="font-sans text-[13px] leading-[1.45] text-text-secondary">
                Chỗ giữ tạm của bạn đã được giải phóng. Nhấn tạo đơn mới để nhận mã VietQR khác với
                thời hạn 15 phút mới.
              </p>
              <p className="font-sans text-[12px] leading-[1.45] text-text-muted">
                Nếu bạn lỡ chuyển khoản sau khi hết giờ, giao dịch sẽ tự động chuyển sang mục Cần xử
                lý để trung tâm đối soát.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-[12px]">
            <Button
              type="button"
              variant="primary"
              onClick={() =>
                onNavigate(
                  order.orderType === ORDER_TYPE.Membership
                    ? ROUTES.MEMBER.MEMBERSHIP_CHECKOUT
                    : ROUTES.PUBLIC.CLASSES,
                  order.orderType === ORDER_TYPE.Membership ? { planId: order.itemId } : undefined,
                )
              }
            >
              TẠO ĐƠN THANH TOÁN MỚI
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
            >
              QUAY LẠI GÓI CỦA TÔI
            </Button>
          </div>
        </section>
      )}

      {/* STATE 4: ANOMALY / NEEDS RESOLUTION */}
      {effectiveStatus === ORDER_STATUS.NeedsResolution && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-[22px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[32px] backdrop-blur-[8px] sm:p-[40px]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[16px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="danger" label="CẦN XỬ LÝ BẤT THƯỜNG" />
          </div>

          <div className="flex flex-col gap-[6px]">
            <h2 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary">
              GIAO DỊCH ĐANG CHỜ ĐỐI SOÁT
            </h2>
            <p className="font-sans text-[13px] leading-[1.45] text-text-secondary">
              Hệ thống đã ghi nhận tiền chuyển khoản của bạn cho {order.itemName}, nhưng giao dịch
              cần nhân viên kiểm tra thủ công.
            </p>
          </div>

          <InlineBanner
            variant="error"
            title={`Tiền của bạn được bảo đảm an toàn · Mã đối soát #${order.anomalyCode ?? order.orderCode}`}
            description="Lễ tân hoặc Quản lý sẽ liên hệ trong giờ mở cửa để hỗ trợ hoàn tất đơn, chuyển lớp khác còn chỗ hoặc hoàn tiền 100%."
          />

          <div className="flex w-full flex-col gap-[8px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[16px] font-sans text-[13px]">
            <div className="flex items-start justify-between gap-4">
              <span className="text-text-muted">Số tiền đã nhận</span>
              <span className="font-medium text-text-primary">{formatVnd(order.amountVnd)}</span>
            </div>
            {order.anomalyReason && (
              <div className="flex items-start justify-between gap-4">
                <span className="text-text-muted">Nguyên nhân</span>
                <span className="text-right font-medium text-text-primary">
                  {order.anomalyReason}
                </span>
              </div>
            )}
            <div className="flex items-start justify-between gap-4">
              <span className="text-text-muted">Hướng xử lý</span>
              <span className="text-right font-medium text-text-primary">
                Chấp nhận đơn, chuyển lớp khác hoặc hoàn tiền về tài khoản gốc
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-[12px]">
            <Button
              type="button"
              variant="primary"
              onClick={() => onNavigate(ROUTES.MEMBER.SUPPORT)}
            >
              GỬI PHIẾU HỖ TRỢ NGAY
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.MEMBER.HOME)}
            >
              VỀ TRANG CHỦ MEMBER
            </Button>
          </div>
        </section>
      )}

      {/* STATE 5: CANCELLED */}
      {effectiveStatus === ORDER_STATUS.Cancelled && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-[22px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[32px] backdrop-blur-[8px] sm:p-[40px]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[16px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="muted" label="ĐÃ HỦY ĐƠN" />
          </div>

          <div className="flex flex-col gap-[6px]">
            <h2 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary">
              ĐƠN THANH TOÁN ĐÃ ĐƯỢC HỦY
            </h2>
            <p className="font-sans text-[13px] leading-[1.45] text-text-secondary">
              Đơn #{order.orderCode} ({order.itemName} · {formatVnd(order.amountVnd)}) đã bị hủy và
              chỗ giữ tạm đã được giải phóng. Vui lòng không chuyển khoản vào mã QR cũ.
            </p>
          </div>

          <div className="flex flex-wrap gap-[12px]">
            <Button
              type="button"
              variant="primary"
              onClick={() =>
                onNavigate(
                  order.orderType === ORDER_TYPE.Membership
                    ? ROUTES.MEMBER.MEMBERSHIP_CHECKOUT
                    : ROUTES.PUBLIC.CLASSES,
                  order.orderType === ORDER_TYPE.Membership ? { planId: order.itemId } : undefined,
                )
              }
            >
              TẠO ĐƠN MỚI
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.MEMBER.HOME)}
            >
              VỀ TRANG CHỦ MEMBER
            </Button>
          </div>
        </section>
      )}

      {/* STATE 6: RESOLVED */}
      {effectiveStatus === ORDER_STATUS.Resolved && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-[22px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[32px] backdrop-blur-[8px] sm:p-[40px]">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[16px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="success" label="ĐÃ ĐỐI SOÁT & XỬ LÝ" />
          </div>

          <div className="flex flex-col gap-[6px]">
            <h2 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary">
              GIAO DỊCH ĐÃ ĐƯỢC XỬ LÝ XONG
            </h2>
            <p className="font-sans text-[13px] leading-[1.45] text-text-secondary">
              Trung tâm đã hoàn tất đối soát đơn #{order.orderCode} ({order.itemName} ·{' '}
              {formatVnd(order.amountVnd)}). Vui lòng kiểm tra gói thành viên, lịch học hoặc mục
              Biên nhận của bạn.
            </p>
          </div>

          <div className="flex flex-wrap gap-[12px]">
            <Button
              type="button"
              variant="primary"
              onClick={() => onNavigate(ROUTES.MEMBER.RECEIPTS)}
            >
              XEM BIÊN NHẬN
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.MEMBER.HOME)}
            >
              VỀ TRANG CHỦ MEMBER
            </Button>
          </div>
        </section>
      )}
    </MemberPortalLayout>
  )
}
