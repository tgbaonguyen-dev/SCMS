import { useMemo } from 'react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber, AnimatedVnd, CountdownFlow } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { KpiGridSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS } from '@/features/payments/types/payment.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

export interface MemberHomePageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}

interface HomeTodoCard {
  id: string
  tag: string
  title: string
  description: string
  ctaLabel: string
  ctaVariant: 'primary' | 'secondary'
  onAction: () => void
}

/**
 * Screen: M01 · Trang chủ Member (Tổng quan tập luyện & Việc cần làm)
 */
export function MemberHomePage({ onNavigate, onLoggedOut }: MemberHomePageProps) {
  const {
    membershipSummary,
    sessions,
    orders,
    cancelledChoices,
    todoItems,
    isLoadingPortalData,
    portalDataError,
    refreshPortalData,
  } = useMemberPortal()

  const pendingOrder = orders.find((o) => o.status === ORDER_STATUS.Pending)
  const pendingCountdown = useOrderCountdown(pendingOrder?.expiresAtMs, Boolean(pendingOrder))

  const upcomingSessions = sessions.filter((s) => s.status === 'Scheduled').slice(0, 4)
  const nextSession = upcomingSessions[0]

  const actionItems = useMemo<HomeTodoCard[]>(() => {
    const list: HomeTodoCard[] = []
    const seenKeys = new Set<string>()

    // 1. Pending payment orders
    for (const order of orders.filter((o) => o.status === ORDER_STATUS.Pending)) {
      const key = `order-${order.id}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      list.push({
        id: key,
        tag: `ĐƠN CHỜ THANH TOÁN · ${order.orderCode}`,
        title: `${order.itemName} (${formatVnd(order.amountVnd)})`,
        description: 'Hoàn tất thanh toán VietQR trong 15 phút để giữ chỗ chính thức.',
        ctaLabel: 'THANH TOÁN QR',
        ctaVariant: 'primary',
        onAction: () => onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: order.id }),
      })
    }

    // 2. Cancelled classes awaiting choice
    for (const notice of cancelledChoices.filter((c) => c.status === 'PendingChoice')) {
      const key = `cancelled-${notice.id}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      list.push({
        id: key,
        tag: `LỚP BỊ HỦY · CÒN ${notice.daysLeftToChoose} NGÀY`,
        title: `Lớp ${notice.className} bị trung tâm hủy`,
        description: 'Chọn hoàn tiền 100% hoặc chuyển sang lớp khác (hiện rõ chênh lệch giá).',
        ctaLabel: 'CHỌN PHƯƠNG ÁN',
        ctaVariant: 'primary',
        onAction: () => onNavigate(ROUTES.MEMBER.CANCELLED_CHOICE, { noticeId: notice.id }),
      })
    }

    // 3. Backend todoItems (reviews, emergency contact <16, etc.)
    for (const todo of todoItems) {
      const upperType = todo.type.toUpperCase()
      if (upperType.includes('CANCELLED') || upperType.includes('ORDER')) continue

      if (upperType.includes('REVIEW')) {
        const key = `review-${todo.referenceId}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)
        list.push({
          id: key,
          tag: 'ĐÁNH GIÁ LỚP HỌC',
          title: todo.title || 'Đánh giá lớp học đã hoàn thành',
          description: todo.deadline
            ? `Hạn đánh giá đến ${formatDateVn(todo.deadline.slice(0, 10))} (trong 14 ngày sau khi kết thúc).`
            : 'Đánh giá lớp học và HLV trong vòng 14 ngày.',
          ctaLabel: 'ĐÁNH GIÁ NGAY',
          ctaVariant: 'primary',
          onAction: () =>
            onNavigate(ROUTES.MEMBER.MY_CLASS_DETAIL, { classId: String(todo.referenceId) }),
        })
      } else if (upperType.includes('EMERGENCY') || upperType.includes('UNDER_16')) {
        const key = `emergency-${todo.referenceId}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)
        list.push({
          id: key,
          tag: 'BỔ SUNG HỒ SƠ · HỌC VIÊN < 16 TUỔI',
          title: todo.title || 'Bổ sung thông tin liên hệ khẩn cấp',
          description:
            'Học viên dưới 16 tuổi cần cập nhật tên và số điện thoại người liên hệ khẩn cấp trước khi mua gói hoặc đăng ký lớp.',
          ctaLabel: 'BỔ SUNG NGAY',
          ctaVariant: 'primary',
          onAction: () => onNavigate(`${ROUTES.MEMBER.PROFILE}?prompt=emergency-contact`),
        })
      } else {
        const key = `todo-${todo.type}-${todo.referenceId}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)
        list.push({
          id: key,
          tag: 'VIỆC CẦN LÀM',
          title: todo.title,
          description: todo.deadline
            ? `Hạn xử lý: ${formatDateVn(todo.deadline.slice(0, 10))}`
            : 'Vui lòng kiểm tra và hoàn tất.',
          ctaLabel: 'XEM CHI TIẾT',
          ctaVariant: 'secondary',
          onAction: () => onNavigate(ROUTES.MEMBER.PROFILE),
        })
      }
    }

    return list
  }, [cancelledChoices, onNavigate, orders, todoItems])

  return (
    <MemberPortalLayout
      activeNav="home"
      title="Trang Chủ"
      subtitle=""
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {portalDataError && (
        <InlineBanner
          variant="error"
          title="Không thể tải dữ liệu Cổng Học viên"
          description={portalDataError}
          actionLabel="Thử lại"
          onAction={() => {
            void refreshPortalData()
          }}
        />
      )}

      {/* Real "Việc cần làm" Section */}
      <section className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-6 py-5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
              Việc cần làm
            </h2>
            <span className="rounded-full border border-brand-orange/30 bg-brand-orange/10 px-2.5 py-0.5 font-mono text-[12px] font-semibold tabular-nums text-brand-orange">
              <AnimatedNumber value={actionItems.length} />
            </span>
          </div>
          {isLoadingPortalData && (
            <span role="status" className="font-sans text-[12px] text-text-muted">
              Đang đồng bộ dữ liệu...
            </span>
          )}
        </div>

        {actionItems.length === 0 ? (
          <div className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 py-3.5 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-0.5">
              <p className="font-sans text-[13px] font-semibold text-status-success">
                Không có việc cần xử lý gấp
              </p>
              <p className="font-sans text-[12px] text-text-secondary">
                Đơn thanh toán, lớp học và thông tin hồ sơ của bạn đều đang ổn định.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
              >
                KHÁM PHÁ LỚP MỞ
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
              >
                QUẢN LÝ GÓI
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
            {actionItems.map((item, idx) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full flex-col justify-between gap-4 rounded-lg border border-brand-orange/30 bg-[#121318]/90 px-5 py-4 transition-colors hover:border-brand-orange/60 sm:flex-row sm:items-center"
              >
                <div className="flex flex-col gap-1">
                  <p className="font-sans text-[11px] font-semibold leading-[1.35] tracking-[0.04em] text-brand-orange uppercase">
                    {item.tag}
                  </p>
                  <p className="font-display text-[16px] font-bold leading-[1.25] text-text-primary">
                    {item.title}
                  </p>
                  <p className="font-sans text-[12px] leading-[1.5] text-text-secondary">
                    {item.description}
                  </p>
                </div>
                <Button
                  type="button"
                  variant={item.ctaVariant}
                  className="shrink-0"
                  onClick={item.onAction}
                >
                  {item.ctaLabel}
                </Button>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {isLoadingPortalData && sessions.length === 0 && orders.length === 0 ? (
        <div className="flex flex-col gap-5">
          <KpiGridSkeleton count={3} />
          <ListRowsSkeleton rows={3} label="Đang tải lịch học và việc cần làm..." />
        </div>
      ) : (
        <>
          {/* Unified Hairline Telemetry Strip */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-3 md:divide-x md:divide-y-0"
          >
            {/* Cell 1: Current Membership */}
            <div
              onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate(ROUTES.MEMBER.MEMBERSHIPS)
              }}
              className="flex h-full cursor-pointer flex-col items-start gap-2.5 px-6 py-5 transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-sans text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                  Gói thành viên
                </span>
                <StatusDot
                  tone={membershipSummary.activePlanName ? 'success' : 'muted'}
                  label={membershipSummary.activePlanName ? 'Đang hiệu lực' : 'Chưa có gói'}
                />
              </div>
              <p className="font-display text-[22px] font-bold leading-[1.25] tabular-nums text-text-primary">
                {membershipSummary.activePlanName ?? 'Chưa kích hoạt'}
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] tabular-nums text-text-secondary">
                {membershipSummary.activeEndDateIso ? (
                  <>
                    Hết hạn: {formatDateVn(membershipSummary.activeEndDateIso)} (còn{' '}
                    <AnimatedNumber value={membershipSummary.remainingDays} /> ngày)
                  </>
                ) : (
                  'Mua gói để tập không giới hạn khu Gym & Hồ bơi'
                )}
              </p>
              <p className="font-sans text-[12px] font-medium leading-[1.5] tabular-nums text-text-muted">
                {membershipSummary.upcomingPlanName ? (
                  <>
                    Gói nối tiếp: {membershipSummary.upcomingPlanName} · Tối đa +
                    <AnimatedNumber value={membershipSummary.maxAdditionalDays} /> ngày
                  </>
                ) : (
                  <>
                    Gói nối tiếp: Chưa có · Tối đa +
                    <AnimatedNumber value={membershipSummary.maxAdditionalDays} /> ngày
                  </>
                )}
              </p>
            </div>

            {/* Cell 2: Next Session */}
            <div
              onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate(ROUTES.MEMBER.SCHEDULE)
              }}
              className="flex h-full cursor-pointer flex-col items-start gap-2.5 px-6 py-5 transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-sans text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                  Buổi học sắp tới
                </span>
                <StatusDot
                  tone={nextSession ? 'orange' : 'muted'}
                  label={
                    nextSession
                      ? `${DAY_LABELS[nextSession.dayOfWeek] ?? ''} · ${nextSession.startTime}`
                      : 'Trống lịch'
                  }
                />
              </div>
              <p className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                {nextSession ? nextSession.className : 'Chưa có buổi sắp tới'}
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] tabular-nums text-text-secondary">
                {nextSession
                  ? `Buổi ${String(nextSession.sessionNumber).padStart(2, '0')}/${nextSession.totalSessions} · ${nextSession.startTime}–${nextSession.endTime} · ${nextSession.roomName}`
                  : 'Khám phá các lớp đang mở để bắt đầu tập cùng Coach.'}
              </p>
              <p className="font-sans text-[12px] font-medium leading-[1.5] text-text-muted">
                {nextSession
                  ? `Coach ${nextSession.coachName} · Nhắc trước 2 giờ`
                  : 'Lịch sẽ tự cập nhật sau khi thanh toán lớp'}
              </p>
            </div>

            {/* Cell 3: Pending QR Order */}
            <div
              onClick={() => {
                if (pendingOrder) {
                  onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: pendingOrder.id })
                } else {
                  onNavigate(ROUTES.MEMBER.RECEIPTS)
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  if (pendingOrder) {
                    onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: pendingOrder.id })
                  } else {
                    onNavigate(ROUTES.MEMBER.RECEIPTS)
                  }
                }
              }}
              className="flex h-full cursor-pointer flex-col items-start gap-2.5 px-6 py-5 transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="font-sans text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                  Đơn chờ thanh toán
                </span>
                {pendingOrder ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-sans text-[12px] font-medium leading-[1.5] tabular-nums text-brand-orange">
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] shrink-0 rounded-full bg-brand-orange"
                    />
                    <span>
                      Còn <CountdownFlow secondsLeft={pendingCountdown.secondsLeft} />
                    </span>
                  </span>
                ) : (
                  <StatusDot tone="success" label="Không có đơn chờ" />
                )}
              </div>
              <p className="font-display text-[22px] font-bold leading-[1.25] tabular-nums text-text-primary">
                {pendingOrder ? <AnimatedVnd value={pendingOrder.amountVnd} /> : '0 ₫'}
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
                {pendingOrder
                  ? `${pendingOrder.itemName} (${pendingOrder.orderCode})`
                  : 'Mọi đơn hàng đã được thanh toán hoàn tất.'}
              </p>
              <p className="font-sans text-[12px] font-medium leading-[1.5] text-brand-orange">
                {pendingOrder
                  ? 'Quét VietQR trước khi hết hạn giữ chỗ →'
                  : 'Xem biên nhận thanh toán PDF →'}
              </p>
            </div>
          </motion.section>

          {/* Weekly Schedule Preview Table */}
          <section className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-6 py-5 backdrop-blur-md">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
                Lịch học tuần này
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
                className="shrink-0 cursor-pointer whitespace-nowrap font-sans text-[13px] font-medium text-brand-orange transition-opacity hover:opacity-85"
              >
                Xem toàn bộ lịch →
              </button>
            </div>

            {upcomingSessions.length === 0 ? (
              <p className="py-4 font-sans text-[14px] text-text-muted">
                Bạn chưa có buổi học nào trong tuần này.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {upcomingSessions.map((ses) => (
                  <div
                    key={ses.id}
                    className="grid grid-cols-1 gap-2 py-3.5 font-sans text-[13px] sm:grid-cols-12 sm:items-center"
                  >
                    <span className="whitespace-nowrap font-semibold tabular-nums text-brand-orange sm:col-span-3">
                      {DAY_LABELS[ses.dayOfWeek]} · {formatDateVn(ses.dateIso).slice(0, 5)} ·{' '}
                      {ses.startTime}–{ses.endTime}
                    </span>
                    <span className="font-medium text-text-primary sm:col-span-4">
                      {ses.className} (Buổi {String(ses.sessionNumber).padStart(2, '0')})
                    </span>
                    <span className="text-text-secondary sm:col-span-3">
                      Coach {ses.coachName}
                      {ses.isSubstituteCoach ? ' (Dạy thay)' : ''}
                    </span>
                    <span className="text-text-muted sm:col-span-2 sm:text-right">{ses.roomName}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </MemberPortalLayout>
  )
}
