import { useEffect } from 'react'
import vietqrSampleSvg from '@/assets/icons/vietqr-sample.svg'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS, ORDER_TYPE } from '@/features/payments/types/payment.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatMmSs } from '@/utils/format'

export interface QrPaymentPageProps {
  orderId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: M06 · Thanh toán VietQR (4 states: Pending, Paid, Expired 15m, Anomaly)
 * UC35, NFR-12 | Figma: 36:346, 79:5, 79:32, 79:54
 */
export function QrPaymentPage({ orderId, onNavigate, onLoggedOut }: QrPaymentPageProps) {
  const {
    orders,
    cancelPendingOrder,
    refreshOrderStatus,
    simulateOrderPaid,
    simulateOrderExpired,
    simulateOrderAnomaly,
  } = useMemberPortal()
  const { showToast } = useToast()

  const order =
    (orderId ? orders.find((item) => item.id === orderId) : undefined) ??
    orders.find((item) => item.status === ORDER_STATUS.Pending) ??
    orders[0]

  const isPending = order?.status === ORDER_STATUS.Pending
  const { secondsLeft, isExpired } = useOrderCountdown(order?.expiresAtMs, isPending)

  const useMockOrderFlow = env.useMockApi || env.useMockPayments

  useEffect(() => {
    if (order && isPending && isExpired) {
      if (useMockOrderFlow) {
        simulateOrderExpired(order.id)
      } else {
        void refreshOrderStatus(order.id)
      }
    }
  }, [isExpired, isPending, order, refreshOrderStatus, simulateOrderExpired, useMockOrderFlow])

  // Real API mode (NFR-12): poll GET /api/orders/{id} every 3s while Pending
  useEffect(() => {
    if (useMockOrderFlow || !order || !isPending || isExpired) return

    const pollTimer = window.setInterval(() => {
      void refreshOrderStatus(order.id)
    }, 3000)

    return () => window.clearInterval(pollTimer)
  }, [isExpired, isPending, order, refreshOrderStatus, useMockOrderFlow])

  const handleCopyTransferContent = () => {
    if (!order) return
    void navigator.clipboard?.writeText(order.transferContent)
    showToast({
      variant: 'success',
      title: 'Đã sao chép nội dung chuyển khoản',
      description: `Nội dung: ${order.transferContent}`,
    })
  }

  const handleCancelOrder = async () => {
    if (!order) return
    const result = await cancelPendingOrder(order.id)
    if (result.ok) {
      showToast({
        variant: 'info',
        title: 'Đã hủy đơn thanh toán',
        description: `Đơn ${order.orderCode} đã được hủy và nhả chỗ giữ tạm.`,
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
  }

  if (!order) {
    return (
      <MemberPortalLayout
        activeNav="memberships"
        title="THANH TOÁN VIETQR"
        subtitle="Không tìm thấy đơn hàng nào đang chờ thanh toán."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        <div className="flex flex-col items-start gap-4 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px]">
          <p className="font-sans text-[14px] text-text-secondary">
            Bạn chưa có đơn thanh toán nào. Hãy chọn gói thành viên hoặc lớp học để tạo đơn mới.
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
        </div>
      </MemberPortalLayout>
    )
  }

  return (
    <MemberPortalLayout
      activeNav={order.orderType === ORDER_TYPE.Membership ? 'memberships' : 'schedule'}
      title="THANH TOÁN VIETQR"
      subtitle="Quét mã QR bằng ứng dụng ngân hàng. Hệ thống tự động xác nhận ngay khi tiền về."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* STATE 1: PENDING (Figma 36:346) */}
      {order.status === ORDER_STATUS.Pending && (
        <section className="flex flex-col gap-[20px]">
          <div className="flex flex-col items-center gap-[32px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-6 py-8 backdrop-blur-[8px] lg:flex-row lg:px-[40px] lg:py-[36px]">
            {/* White QR Matrix Box (Figma 36:387) */}
            <div className="flex h-[290px] w-[260px] shrink-0 flex-col items-center justify-center gap-[10px] rounded-[4px] bg-white p-[24px]">
              <img
                src={order.qrCodeUrl || vietqrSampleSvg}
                alt={`Mã VietQR cho đơn ${order.orderCode}`}
                width={190}
                height={190}
                className="block shrink-0"
              />
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-inverse">
                VIETQR · NAPAS 24/7
              </p>
            </div>

            {/* Right QR Details (Figma 36:412) */}
            <div className="flex min-w-0 flex-1 flex-col items-start gap-[16px]">
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <StatusDot tone="orange" label="Đang chờ thanh toán (tự động cập nhật)" />
                <p className="font-display text-[22px] font-bold leading-[1.25] text-brand-orange">
                  HẾT HẠN SAU {formatMmSs(secondsLeft)}
                </p>
              </div>

              <p className="font-display text-[36px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
                {formatVnd(order.amountVnd)}
              </p>

              <div className="flex flex-col gap-[2px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
                  Đơn hàng
                </span>
                <p className="font-sans text-[14px] text-text-primary">
                  #{order.orderCode} · {order.itemName}
                </p>
              </div>

              <div className="flex flex-col gap-[2px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
                  Ngân hàng thụ hưởng
                </span>
                <p className="font-sans text-[14px] text-text-primary">
                  {order.bankName} · {order.bankAccountNumber} · {order.bankAccountName}
                </p>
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
                    onClick={handleCopyTransferContent}
                    className="cursor-pointer rounded-[3px] border border-border-strong px-2.5 py-1 font-sans text-[11px] font-semibold uppercase tracking-[0.36px] text-brand-orange transition-colors hover:border-brand-orange"
                  >
                    Sao chép
                  </button>
                </div>
              </div>

              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
                Mã QR chỉ có hiệu lực 15 phút và không làm mới (BR-4). Nếu quá hạn, vui lòng tạo lại
                đơn mới.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="button" variant="secondary" onClick={handleCancelOrder}>
                  HỦY ĐƠN CHƯA THANH TOÁN
                </Button>
              </div>
            </div>
          </div>

          {/* DEV Webhook Simulator Strip (temporary mock while /api/orders/* is not on dev) */}
          {useMockOrderFlow && (
            <div className="flex flex-col gap-3 rounded-[4px] border border-dashed border-border-strong bg-[rgba(19,22,28,0.65)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-0.5">
                <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.48px] text-status-info">
                  Mô phỏng Webhook VietQR (DEV)
                </span>
                <span className="font-sans text-[12px] text-text-muted">
                  Kiểm thử nhanh 3 trạng thái phản hồi trên Figma (79:5, 79:32, 79:54) mà không cần
                  chuyển khoản thật.
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    simulateOrderPaid(order.id)
                    showToast({
                      variant: 'success',
                      title: 'Thanh toán thành công',
                      description: `Đơn ${order.orderCode} đã được xác nhận tự động và phát hành biên nhận.`,
                    })
                  }}
                >
                  GIẢ LẬP ĐÃ TRẢ TIỀN
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => simulateOrderExpired(order.id)}
                >
                  HẾT HẠN 15P
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => simulateOrderAnomaly(order.id)}
                >
                  BẤT THƯỜNG
                </Button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STATE 2: PAID SUCCESS (Figma 79:5) */}
      {order.status === ORDER_STATUS.Paid && (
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
                {formatVnd(order.amountVnd)} (VietQR · {order.bankName})
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-text-muted">Biên nhận thanh toán</span>
              <span className="text-right font-semibold text-text-secondary">
                #{order.receiptCode ?? `BN2026-${order.orderCode.slice(-6)}`} (Đã lưu tại mục Biên
                nhận)
              </span>
            </div>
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

      {/* STATE 3: EXPIRED 15 MIN (Figma 79:32) */}
      {order.status === ORDER_STATUS.Expired && (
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
                lý để trung tâm đối soát (FR-3.6).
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

      {/* STATE 4: ANOMALY / NEEDS RESOLUTION (Figma 79:54) */}
      {order.status === ORDER_STATUS.NeedsResolution && (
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
              cần nhân viên kiểm tra thủ công theo quy tắc FR-3.6.
            </p>
          </div>

          <InlineBanner
            variant="error"
            title={`Tiền của bạn được bảo đảm an toàn · Mã đối soát #${order.anomalyCode ?? 'EXC-001'}`}
            description="Lễ tân hoặc Quản lý sẽ liên hệ trong giờ mở cửa (06:00 – 22:00) để hỗ trợ hoàn tất đơn, chuyển lớp khác còn chỗ hoặc hoàn tiền 100%."
          />

          <div className="flex w-full flex-col gap-[8px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[16px] font-sans text-[13px]">
            <div className="flex items-start justify-between gap-4">
              <span className="text-text-muted">Số tiền đã nhận</span>
              <span className="font-medium text-text-primary">{formatVnd(order.amountVnd)}</span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="text-text-muted">Nguyên nhân</span>
              <span className="text-right font-medium text-text-primary">
                {order.anomalyReason}
              </span>
            </div>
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
    </MemberPortalLayout>
  )
}
