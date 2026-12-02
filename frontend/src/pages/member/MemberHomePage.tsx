import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS } from '@/features/payments/types/payment.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { formatMmSs } from '@/utils/format'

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

/**
 * Screen: M01 · Trang chủ Member (Tổng quan tập luyện) | Figma: 04 · Role — Member (36:5)
 */
export function MemberHomePage({ onNavigate, onLoggedOut }: MemberHomePageProps) {
  const { membershipSummary, sessions, orders, cancelledChoices } = useMemberPortal()

  const pendingOrder = orders.find((o) => o.status === ORDER_STATUS.Pending)
  const pendingCountdown = useOrderCountdown(pendingOrder?.expiresAtMs, Boolean(pendingOrder))

  const pendingCancelledChoice = cancelledChoices.find((c) => c.status === 'PendingChoice')
  const upcomingSessions = sessions.filter((s) => s.status === 'Scheduled').slice(0, 4)
  const nextSession = upcomingSessions[0]

  return (
    <MemberPortalLayout
      activeNav="home"
      title="TỔNG QUAN TẬP LUYỆN"
      subtitle="Tổng quan lịch tập sắp tới, gói thành viên và các việc cần xử lý."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Action Required Row (Figma 36:45) */}
      <section className="grid grid-cols-1 gap-[20px] xl:grid-cols-2">
        <div className="flex flex-col justify-between gap-4 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[22px] py-[18px] backdrop-blur-[8px] sm:flex-row sm:items-center">
          <div className="flex flex-col gap-[4px]">
            <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
              GÓI THÀNH VIÊN · NỐI TIẾP 180 NGÀY
            </p>
            <p className="font-display text-[17px] font-bold leading-[1.25] text-text-primary">
              {membershipSummary.activePlanName
                ? `Còn mua nối tiếp tối đa +${membershipSummary.maxAdditionalDays} ngày`
                : 'Bạn chưa có gói thành viên tự tập'}
            </p>
            <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
              {membershipSummary.activePlanName
                ? 'Mua thêm trước khi hết hạn để gói mới tự động nối tiếp ngày hôm sau.'
                : 'Đăng ký gói 30 / 90 / 180 ngày để sử dụng tự do khu gym và hồ bơi 25m.'}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            className="shrink-0"
            onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
          >
            QUẢN LÝ GÓI
          </Button>
        </div>

        {pendingCancelledChoice ? (
          <div className="flex flex-col justify-between gap-4 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[22px] py-[18px] backdrop-blur-[8px] sm:flex-row sm:items-center">
            <div className="flex flex-col gap-[4px]">
              <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
                THÔNG BÁO HỦY LỚP · CÒN {pendingCancelledChoice.daysLeftToChoose} NGÀY
              </p>
              <p className="font-display text-[17px] font-bold leading-[1.25] text-text-primary">
                Lớp {pendingCancelledChoice.className} bị trung tâm hủy
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
                Chọn hoàn tiền hoặc chuyển sang lớp khác (hiện rõ chênh lệch giá).
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0 border-[rgba(255,255,255,0.3)] bg-[rgba(255,255,255,0.05)]"
              onClick={() =>
                onNavigate(ROUTES.MEMBER.CANCELLED_CHOICE, { noticeId: pendingCancelledChoice.id })
              }
            >
              CHỌN PHƯƠNG ÁN
            </Button>
          </div>
        ) : (
          <div className="flex flex-col justify-between gap-4 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[22px] py-[18px] backdrop-blur-[8px] sm:flex-row sm:items-center">
            <div className="flex flex-col gap-[4px]">
              <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-status-success">
                TRẠNG THÁI LỚP HỌC · ỔN ĐỊNH
              </p>
              <p className="font-display text-[17px] font-bold leading-[1.25] text-text-primary">
                Không có lớp bị hủy cần xử lý
              </p>
              <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
                Tất cả các đăng ký lớp của bạn đã được xử lý hoàn tất.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="shrink-0"
              onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
            >
              XEM LỚP ĐANG MỞ
            </Button>
          </div>
        )}
      </section>

      {/* 3 Summary KPI Cards (Figma 36:60) */}
      <section className="grid grid-cols-1 gap-[20px] md:grid-cols-3">
        {/* Card 1: Current Membership */}
        <div
          onClick={() => onNavigate(ROUTES.MEMBER.MEMBERSHIPS)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onNavigate(ROUTES.MEMBER.MEMBERSHIPS)
          }}
          className="flex cursor-pointer flex-col items-start gap-[10px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[24px] py-[22px] backdrop-blur-[8px] transition-colors hover:border-brand-orange/60"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
              GÓI THÀNH VIÊN
            </span>
            <StatusDot
              tone={membershipSummary.activePlanName ? 'success' : 'muted'}
              label={membershipSummary.activePlanName ? 'Đang hiệu lực' : 'Chưa có gói'}
            />
          </div>
          <p className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
            {membershipSummary.activePlanName ?? 'Chưa kích hoạt'}
          </p>
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
            {membershipSummary.activeEndDateIso
              ? `Hết hạn: ${formatDateVn(membershipSummary.activeEndDateIso)} (còn ${membershipSummary.remainingDays} ngày)`
              : 'Mua gói để tập không giới hạn khu Gym & Hồ bơi'}
          </p>
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            {membershipSummary.upcomingPlanName
              ? `Gói nối tiếp: ${membershipSummary.upcomingPlanName} · Tối đa +${membershipSummary.maxAdditionalDays} ngày`
              : `Gói nối tiếp: Chưa có · Tối đa +${membershipSummary.maxAdditionalDays} ngày`}
          </p>
        </div>

        {/* Card 2: Next Session */}
        <div
          onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onNavigate(ROUTES.MEMBER.SCHEDULE)
          }}
          className="flex cursor-pointer flex-col items-start gap-[10px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[24px] py-[22px] backdrop-blur-[8px] transition-colors hover:border-brand-orange/60"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
              BUỔI HỌC SẮP TỚI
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
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
            {nextSession
              ? `Buổi ${String(nextSession.sessionNumber).padStart(2, '0')}/${nextSession.totalSessions} · ${nextSession.startTime}–${nextSession.endTime} · ${nextSession.roomName}`
              : 'Khám phá các lớp đang mở để bắt đầu tập cùng Coach.'}
          </p>
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
            {nextSession
              ? `Coach ${nextSession.coachName} · Nhắc trước 2 giờ`
              : 'Lịch sẽ tự cập nhật sau khi thanh toán lớp'}
          </p>
        </div>

        {/* Card 3: Pending QR Order */}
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
          className="flex cursor-pointer flex-col items-start gap-[10px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[24px] py-[22px] backdrop-blur-[8px] transition-colors hover:border-brand-orange/60"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
              ĐƠN CHỜ THANH TOÁN
            </span>
            <StatusDot
              tone={pendingOrder ? 'orange' : 'success'}
              label={
                pendingOrder
                  ? `Còn ${formatMmSs(pendingCountdown.secondsLeft)}`
                  : 'Không có đơn chờ'
              }
            />
          </div>
          <p className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
            {pendingOrder ? formatVnd(pendingOrder.amountVnd) : '0 ₫'}
          </p>
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
            {pendingOrder
              ? `${pendingOrder.itemName} (${pendingOrder.orderCode})`
              : 'Mọi đơn hàng đã được thanh toán hoàn tất.'}
          </p>
          <p className="font-sans text-[13px] font-medium leading-[1.5] text-brand-orange">
            {pendingOrder
              ? 'Quét VietQR trước khi hết hạn giữ chỗ →'
              : 'Xem biên nhận thanh toán PDF →'}
          </p>
        </div>
      </section>

      {/* Weekly Schedule Preview Table (Figma M01 bottom card) */}
      <section className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[28px] py-[24px] backdrop-blur-[8px]">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-[20px] font-bold uppercase leading-[1.25] text-text-primary">
            LỊCH HỌC TUẦN NÀY
          </h2>
          <button
            type="button"
            onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
            className="cursor-pointer font-sans text-[13px] font-medium text-brand-orange transition-opacity hover:opacity-85"
          >
            Xem toàn bộ lịch →
          </button>
        </div>

        {upcomingSessions.length === 0 ? (
          <p className="py-4 font-sans text-[14px] text-text-muted">
            Bạn chưa có buổi học nào trong tuần này.
          </p>
        ) : (
          <div className="divide-y divide-[rgba(255,255,255,0.06)]">
            {upcomingSessions.map((ses) => (
              <div
                key={ses.id}
                className="grid grid-cols-1 gap-2 py-[14px] font-sans text-[13px] sm:grid-cols-12 sm:items-center"
              >
                <span className="font-semibold text-brand-orange sm:col-span-3">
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
    </MemberPortalLayout>
  )
}
