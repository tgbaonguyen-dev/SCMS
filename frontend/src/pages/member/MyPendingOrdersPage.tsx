import { StatusDot } from '@/components/domain/StatusDot'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS, type PaymentOrder } from '@/features/payments/types/payment.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatMmSs } from '@/utils/format'
import { useMemo } from 'react'

interface PendingOrderRowProps {
  order: PaymentOrder
  onPay: (orderId: string) => void
  onCancel: (orderId: string) => void
}

function PendingOrderRow({ order, onPay, onCancel }: PendingOrderRowProps) {
  const { secondsLeft, isExpired } = useOrderCountdown(order.expiresAtMs, true)

  return (
    <div className="flex flex-col justify-between gap-4 rounded-lg border border-brand-orange/35 bg-[#121318]/90 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-col gap-[4px]">
        <div className="flex flex-wrap items-center gap-[10px]">
          <span className="whitespace-nowrap font-sans text-xs font-semibold tracking-[0.48px] tabular-nums text-brand-orange uppercase">
            {order.orderCode}
          </span>
          <StatusDot
            tone={isExpired ? 'danger' : 'warning'}
            label={isExpired ? 'Đã hết hạn' : `Còn ${formatMmSs(secondsLeft)}`}
            className="whitespace-nowrap tabular-nums"
            textClassName={isExpired ? 'text-status-danger' : 'text-brand-orange'}
          />
        </div>
        <p className="font-sans text-[18px] font-bold text-text-primary">{order.itemName}</p>
        <p className="font-sans text-[13px] text-text-secondary">
          {order.itemSubtitle} · Số tiền:{' '}
          <span className="whitespace-nowrap font-semibold tabular-nums text-text-primary">
            {formatVnd(order.amountVnd)}
          </span>
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-[10px]">
        <Button data-testid={`pending-pay-${order.id}`} type="button" variant="primary" disabled={isExpired} onClick={() => onPay(order.id)}>
          Thanh toán QR
        </Button>
        <Button data-testid={`pending-cancel-${order.id}`} type="button" variant="secondary" onClick={() => onCancel(order.id)}>
          Hủy đơn
        </Button>
      </div>
    </div>
  )
}


/** Orders the member created but has not paid yet: pay with a QR code before the countdown ends, or cancel. */
export function MyPendingOrdersPage({ onNavigate, onLoggedOut }: {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  const { orders, cancelPendingOrder, portalReadStatus, isLoadingPortalData, refreshPortalData } = useMemberPortal()
  const { showToast } = useToast()
  const pendingOrders = useMemo(() => orders.filter((item) => item.status === ORDER_STATUS.Pending), [orders])

  const handleCancelOrder = async (orderId: string) => {
    const res = await cancelPendingOrder(orderId)
    if (res.ok) {
      showToast({ variant: 'info', title: 'Đã hủy đơn chờ thanh toán', description: 'Đơn đã được hủy thành công.' })
    } else if (res.error) {
      showToast({ variant: 'error', title: 'Không thể hủy đơn', description: res.error })
    }
  }

  return (
    <MemberPortalLayout activeNav="pending-orders" title="Đơn Chờ Thanh Toán" subtitle=""
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      {portalReadStatus.orders === 'error' && (
        <LoadErrorState title="Chưa tải được đơn chờ thanh toán"
          message="Dữ liệu bên dưới có thể chưa phải bản mới nhất. Thử lại chỉ tải lại dữ liệu, không thực hiện thao tác nào."
          isRetrying={isLoadingPortalData} onRetry={() => void refreshPortalData()} />
      )}
      <section className="flex flex-col gap-3.5 rounded-xl border border-border-default bg-bg-card p-6 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-text-secondary">
            {pendingOrders.length > 0
              ? 'Vui lòng thanh toán trước khi hết thời gian đếm ngược.'
              : 'Đơn chưa thanh toán sẽ hiện ở đây.'}
          </p>
          <Button type="button" variant="secondary" onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}>
            Khám phá thêm lớp
          </Button>
        </div>
        {pendingOrders.length === 0 ? (
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-7 text-center">
            <p className="font-sans text-[14px] text-text-secondary">Bạn không có đơn nào đang chờ thanh toán.</p>
          </div>
        ) : (
          <PaginatedRows rows={pendingOrders}>
            {(pageRows) => (
              <div className="flex flex-col gap-3">
                {pageRows.map((order) => (
                  <PendingOrderRow key={order.id} order={order}
                    onPay={(orderId) => onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId })}
                    onCancel={handleCancelOrder} />
                ))}
              </div>
            )}
          </PaginatedRows>
        )}
      </section>
    </MemberPortalLayout>
  )
}
