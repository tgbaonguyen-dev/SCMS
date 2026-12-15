import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { motion } from 'motion/react'
import { VietQrFrame } from '@/components/domain/VietQrFrame'
import { QRCodeSVG } from 'qrcode.react'
import vietqrSampleSvg from '@/assets/icons/vietqr-sample.svg'
import { StatusDot } from '@/components/domain/StatusDot'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { AnimatedVnd, CountdownFlow } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { BorderBeam } from '@/components/ui/motion/BorderBeam'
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
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { isSameSignIn, readStoredSession } from '@/lib/http/sessionStorage'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { LATE_OR_WRONG_TRANSFER_NOTE, MEMBERSHIP_CAP_NOTE } from '@/features/policy/centerPolicy'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn } from '@/utils/date'
import { toLoadFailure, type LoadFailureKind } from '@/utils/loadError'

export interface QrPaymentPageProps {
  orderId?: string
  membershipOnly?: boolean
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const POLL_INTERVAL_MS = 3000

/**
 * Screen: M06 · Thanh toán VietQR (Pending, Paid, Expired, Anomaly); the hold time is the order's own expiresAt
 * UC35, BR-4, NFR-12 — Wired directly to GET /api/orders/{id} with 3s polling.
 */
export function QrPaymentPage({ orderId, membershipOnly, onNavigate, onLoggedOut }: QrPaymentPageProps) {
  const { orders, cancelPendingOrder, simulateOrderExpired, refreshPortalData } = useMemberPortal()
  const { session } = useAuth()
  const { showToast } = useToast()
  // An order read belongs to the sign-in that asked for it; another sign-in never sees it.
  const signInKey = session ? (session.signInId ?? String(session.user.id)) : undefined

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

  const [apiOrderRead, setApiOrder] = useState<{ owner: string | undefined; order: PaymentOrder } | null>(null)
  const apiOrder = apiOrderRead && apiOrderRead.owner === signInKey ? apiOrderRead.order : null
  const order = useMockPayments ? mockOrder : (apiOrder && (!resolvedOrderId || apiOrder.id === resolvedOrderId) ? apiOrder : null)

  const [isLoading, setIsLoading] = useState<boolean>(!useMockPayments && !order)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorKind, setErrorKind] = useState<LoadFailureKind | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = () => {
    setIsLoading(true)
    setAttempt(value => value + 1)
  }
  const [isCancelling, setIsCancelling] = useState(false)
  // The unpaid order is cancelled only after this confirmation; closing it sends nothing.
  const [cancelTarget, setCancelTarget] = useState<{ id: string; signInKey: string | undefined } | null>(null)
  const cancelLock = useRef(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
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
              setApiOrder({ owner: signInKey, order: mapOrderDtoToUi(dto) })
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
          setApiOrder(dto ? { owner: signInKey, order: mapOrderDtoToUi(dto) } : null)
          setErrorMsg(null)
          setErrorKind(null)
        }
      } catch (err) {
        if (!signal?.aborted) {
          if (reportAccessDenied(err)) return
          const failure = toLoadFailure(err, 'Không thể tải thông tin đơn thanh toán.')
          setErrorMsg(
            failure.kind === 'not-found'
              ? 'Không tìm thấy đơn thanh toán này.'
              : failure.kind === 'other' && err instanceof Error
                ? err.message
                : failure.message,
          )
          setErrorKind(failure.kind)
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [resolvedOrderId, membershipOnly, signInKey, useMockPayments],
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

  // Auto-transition UI to Expired immediately when the order countdown reaches 00:00 (BR-4 AC)
  const effectiveStatus =
    order && isPending && isExpired ? ORDER_STATUS.Expired : order?.status
  const canCancelOrder = effectiveStatus === ORDER_STATUS.Pending &&
    (env.useMockApi || order?.orderType === ORDER_TYPE.Membership)
  const showingCancelConfirmation = Boolean(canCancelOrder && cancelTarget &&
    cancelTarget.id === order?.id && cancelTarget.signInKey === signInKey)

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
    setCopiedKey(label)
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === label ? null : prev))
    }, 1800)
    showToast({
      variant: 'success',
      title: `Đã sao chép ${label}`,
      description: value,
    })
  }

  const handleCancelOrder = async () => {
    if (!order || !showingCancelConfirmation || cancelLock.current || Date.now() >= order.expiresAtMs) return
    if (!useMockPayments) {
      const currentSession = readStoredSession()
      if (!session || !currentSession || !isSameSignIn(session, currentSession)) return
    }
    cancelLock.current = true
    setIsCancelling(true)
    try {
      const result = await cancelPendingOrder(order)
      if (result.signInChanged) return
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
      cancelLock.current = false
      setIsCancelling(false)
      setCancelTarget(null)
    }
  }

  if (isLoading) {
    return (
      <MemberPortalLayout
        activeNav="memberships"
        title="Thanh Toán VietQR"
        subtitle="Quét mã QR bằng ứng dụng ngân hàng để xác nhận tự động."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        <DetailPanelSkeleton
          sections={2}
          label="Đang tải thông tin đơn thanh toán và mã VietQR..."
        />
      </MemberPortalLayout>
    )
  }

  if (!order) {
    return (
      <MemberPortalLayout
        activeNav="memberships"
        title="Thanh Toán VietQR"
        subtitle={errorMsg ? 'Kiểm tra thông tin đơn thanh toán.' : 'Không có đơn hàng đang chờ thanh toán.'}
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        <div className="flex flex-col items-start gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md">
          {errorMsg && errorKind === 'not-found' ? (
            <>
              <p role="alert" className="font-sans text-[14px] text-text-secondary">
                {errorMsg}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button type="button" onClick={() => onNavigate(ROUTES.MEMBER.HOME)}>
                  Về trang chủ
                </Button>
              </div>
            </>
          ) : errorMsg ? (
            <LoadErrorState
              title="Không tải được đơn hàng"
              message={errorMsg}
              onRetry={retry}
              secondaryActionLabel="Về trang chủ"
              onSecondaryAction={() => onNavigate(ROUTES.MEMBER.HOME)}
              className="w-full"
            />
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
      title="Thanh Toán VietQR"
      subtitle="Quét mã QR bằng ứng dụng ngân hàng. Hệ thống tự động xác nhận khi nhận giao dịch."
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

      {/* STATE 1: PENDING (UC35 — countdown from the order's expiresAt, NO refresh QR button per BR-4) */}
      {effectiveStatus === ORDER_STATUS.Pending && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="flex flex-col gap-5"
        >
          <div className="relative flex flex-col items-center gap-8 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-6 py-8 backdrop-blur-md lg:flex-row lg:px-10 lg:py-9">
            <BorderBeam durationSeconds={7} />
            <VietQrFrame
              accountName={order.bankAccountName}
              accountNumber={order.bankAccountNumber}
              bankName={order.bankName}
              copyAction={order.bankAccountNumber && (
                <button type="button" onClick={() => handleCopyText('số tài khoản', order.bankAccountNumber)}
                  className="mt-3 rounded-md border border-neutral-300 px-3 py-1 text-xs font-semibold hover:border-brand-orange">
                  Sao chép STK
                </button>
              )}
            >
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
                <div className="flex h-[190px] w-[190px] flex-col items-center justify-center rounded-lg border border-dashed border-neutral-400 bg-neutral-100 p-3 text-center">
                  <span className="font-sans text-[12px] font-semibold text-neutral-700">
                    Mã QR chưa sẵn sàng
                  </span>
                  <span className="mt-1 font-sans text-[11px] text-neutral-500">
                    Bạn có thể chuyển khoản thủ công bằng thông tin bên cạnh.
                  </span>
                </div>
              )}
            </VietQrFrame>

            {/* Right QR Details */}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-4">
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <StatusDot tone="orange" label="Đang chờ thanh toán (tự động kiểm tra mỗi 3 giây)" />
                <p className="inline-flex items-baseline gap-2 font-display text-[20px] font-bold leading-[1.25] tabular-nums text-brand-orange">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.48px] text-text-muted">
                    Hết hạn sau
                  </span>
                  <CountdownFlow secondsLeft={secondsLeft} />
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <p className="font-display text-[36px] font-bold leading-[1.15] tabular-nums text-text-primary sm:text-[40px]">
                  <AnimatedVnd value={order.amountVnd} />
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyText('số tiền', String(order.amountVnd))}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.03] px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.36px] text-brand-orange transition-colors hover:border-brand-orange hover:bg-brand-orange/10"
                >
                  {copiedKey === 'số tiền' ? (
                    <Check className="h-3.5 w-3.5 text-status-success" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedKey === 'số tiền' ? 'Đã chép' : 'Sao chép số tiền'}</span>
                </button>
              </div>

              <div className="flex w-full flex-col gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
                <div className="flex flex-col gap-0.5">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.48px] text-text-muted">
                    Đơn hàng
                  </span>
                  <p className="font-sans text-[14px] text-text-primary">
                    <span className="font-mono font-semibold text-brand-orange">#{order.orderCode}</span>{' '}
                    · {order.itemName}
                  </p>
                </div>

                <div className="flex flex-col gap-1 border-t border-white/[0.06] pt-3">
                  <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.48px] text-text-muted">
                    Nội dung chuyển khoản
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="font-sans text-[14px] font-semibold text-text-primary">
                      <span className="font-mono">{order.transferContent}</span>{' '}
                      <span className="font-normal text-text-secondary">
                        (không sửa nội dung để tự động xác nhận)
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopyText('nội dung chuyển khoản', order.transferContent)}
                      className="cursor-pointer rounded-md border border-white/[0.12] bg-white/[0.03] px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.36px] text-brand-orange transition-colors hover:border-brand-orange hover:bg-brand-orange/10"
                    >
                      Sao chép
                    </button>
                  </div>
                </div>
              </div>

              <p data-testid="qr-expiry-note" className="font-sans text-[12px] leading-[1.5] text-text-muted">
                Mã QR có hiệu lực đến {formatDateTimeVn(new Date(order.expiresAtMs))} (theo đồng hồ đếm ngược phía trên) và
                không làm mới. Nếu quá hạn, vui lòng tạo lại đơn mới.
              </p>
              <p data-testid="qr-late-transfer-note" className="font-sans text-[12px] leading-[1.5] text-text-muted">
                {LATE_OR_WRONG_TRANSFER_NOTE}
              </p>
              {order.orderType === ORDER_TYPE.Membership && (
                <p className="font-sans text-[12px] leading-[1.5] text-text-muted">{MEMBERSHIP_CAP_NOTE}</p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {canCancelOrder ? (
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={isCancelling}
                    loadingText="ĐANG HỦY ĐƠN..."
                    onClick={() => setCancelTarget({ id: order.id, signInKey })}
                  >
                    HỦY ĐƠN CHƯA THANH TOÁN
                  </Button>
                ) : (
                  <p data-testid="qr-class-cancel-unavailable" className="text-xs text-text-muted">
                    Nếu không thanh toán đơn lớp, hãy để đơn tự hết hạn. Nếu đã chuyển khoản, hãy kiểm tra trạng thái đơn.
                  </p>
                )}
              </div>
            </div>
          </div>
        </motion.section>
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
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md sm:p-9">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[15px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="success" label="ĐÃ THANH TOÁN" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-[24px] font-bold leading-[1.22] tracking-tight text-text-primary">
              Thanh toán thành công
            </h2>
            <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
              Hệ thống đã xác nhận giao dịch VietQR tự động và kích hoạt {order.itemName}.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-5 font-sans text-[13px]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Mã đơn hàng</span>
              <span className="font-mono font-semibold text-text-primary">#{order.orderCode}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Sản phẩm</span>
              <span className="text-right font-semibold text-text-primary">{order.itemName}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Số tiền đã thanh toán</span>
              <span className="font-semibold tabular-nums text-status-success">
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

          <div className="flex flex-wrap gap-3">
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

      {/* STATE 3: EXPIRED */}
      {effectiveStatus === ORDER_STATUS.Expired && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md sm:p-9">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[15px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="warning" label="ĐƠN HẾT HẠN · 00:00" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-[24px] font-bold leading-[1.22] tracking-tight text-text-primary">
              Mã thanh toán đã hết hạn
            </h2>
            <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
              Đơn thanh toán chỉ có hiệu lực đến thời điểm hết hạn của đơn và không thể gia hạn mã QR cũ. Vui lòng
              không chuyển khoản vào mã này.
            </p>
          </div>

          <div className="flex w-full flex-col items-center gap-6 sm:flex-row">
            <div className="flex h-[170px] w-[170px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-[#0b0d12]">
              <span className="font-display text-[28px] font-bold tabular-nums text-status-warning">00:00</span>
              <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.48px] text-text-muted">
                Mã QR đã khóa
              </span>
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="font-sans text-[14px] font-semibold text-text-primary">
                Đơn #{order.orderCode} · {order.itemName} ({formatVnd(order.amountVnd)})
              </p>
              <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
                Chỗ giữ tạm của bạn đã được giải phóng. Nhấn tạo đơn mới để nhận mã VietQR khác với
                thời hạn mới.
              </p>
              <p className="font-sans text-[12px] leading-[1.5] text-text-muted">
                Nếu bạn lỡ chuyển khoản sau khi hết giờ: {LATE_OR_WRONG_TRANSFER_NOTE}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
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
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md sm:p-9">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[15px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="danger" label="CẦN XỬ LÝ BẤT THƯỜNG" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-[24px] font-bold leading-[1.22] tracking-tight text-text-primary">
              Giao dịch đang chờ đối soát
            </h2>
            <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
              Hệ thống đã ghi nhận tiền chuyển khoản của bạn cho {order.itemName}, nhưng giao dịch
              cần nhân viên kiểm tra thủ công.
            </p>
          </div>

          <InlineBanner
            variant="error"
            title={`Giao dịch đã ghi nhận · Mã đối soát #${order.anomalyCode ?? order.orderCode}`}
            description="Lễ tân hoặc Quản lý sẽ liên hệ trong giờ mở cửa để hỗ trợ hoàn tất đơn, chuyển lớp khác còn chỗ hoặc hoàn tiền 100%."
          />

          <div className="flex w-full flex-col gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4 font-sans text-[13px]">
            <div className="flex items-start justify-between gap-4">
              <span className="text-text-muted">Số tiền đã nhận</span>
              <span className="font-medium tabular-nums text-text-primary">{formatVnd(order.amountVnd)}</span>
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

          <div className="flex flex-wrap gap-3">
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
              Về trang chủ
            </Button>
          </div>
        </section>
      )}

      {/* STATE 5: CANCELLED */}
      {effectiveStatus === ORDER_STATUS.Cancelled && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md sm:p-9">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[15px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="muted" label="ĐÃ HỦY ĐƠN" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-[24px] font-bold leading-[1.22] tracking-tight text-text-primary">
              Đơn thanh toán đã được hủy
            </h2>
            <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
              Đơn #{order.orderCode} ({order.itemName} · {formatVnd(order.amountVnd)}) đã bị hủy và
              chỗ giữ tạm đã được giải phóng. Vui lòng không chuyển khoản vào mã QR cũ.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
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
              Về trang chủ
            </Button>
          </div>
        </section>
      )}

      {/* STATE 6: RESOLVED */}
      {effectiveStatus === ORDER_STATUS.Resolved && (
        <section className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md sm:p-9">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-display text-[15px] font-bold text-text-primary">
              Kinetra · Thanh toán VietQR
            </span>
            <StatusDot tone="success" label="ĐÃ ĐỐI SOÁT & XỬ LÝ" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-[24px] font-bold leading-[1.22] tracking-tight text-text-primary">
              Giao dịch đã được xử lý xong
            </h2>
            <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
              Trung tâm đã hoàn tất đối soát đơn #{order.orderCode} ({order.itemName} ·{' '}
              {formatVnd(order.amountVnd)}). Vui lòng kiểm tra gói thành viên, lịch học hoặc mục
              Biên nhận của bạn.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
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
              Về trang chủ
            </Button>
          </div>
        </section>
      )}
      <ConfirmDestructiveModal
        open={showingCancelConfirmation}
        eyebrow="XÁC NHẬN HỦY ĐƠN"
        title="Hủy đơn chưa thanh toán?"
        description={`Đơn ${order.orderCode} (${order.itemName}, ${formatVnd(order.amountVnd)}) sẽ bị hủy. Mã QR của đơn không còn dùng được.`}
        warningNote="Không hủy đơn nếu bạn đã chuyển khoản. Nếu tiền về sau khi đơn bị hủy, hãy giữ biên lai và liên hệ trung tâm để đối soát."
        confirmLabel="HỦY ĐƠN"
        cancelLabel="GIỮ ĐƠN"
        busy={isCancelling}
        onConfirm={() => {
          void handleCancelOrder()
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </MemberPortalLayout>
  )
}
