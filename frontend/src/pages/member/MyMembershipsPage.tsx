import { useEffect } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  formatMembershipDate,
  isMembershipPurchaseAvailable,
  todayInVietnamIso,
} from '@/features/membership/api/membershipApi'
import { MEMBERSHIP_STATUS } from '@/features/membership/types/membership.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { addDaysIso } from '@/utils/date'

export interface MyMembershipsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function getStatusDisplay(status: string): { label: string; colorClass: string } {
  switch (status) {
    case MEMBERSHIP_STATUS.Active:
      return { label: 'Đang hiệu lực', colorClass: 'text-status-success' }
    case MEMBERSHIP_STATUS.Upcoming:
      return { label: 'Chờ hiệu lực', colorClass: 'text-brand-orange' }
    case MEMBERSHIP_STATUS.PendingPayment:
      return { label: 'Chờ thanh toán', colorClass: 'text-status-warning' }
    case 'Adjusted':
      return { label: 'Đã áp dụng', colorClass: 'text-text-secondary' }
    case MEMBERSHIP_STATUS.Expired:
      return { label: 'Hết hạn', colorClass: 'text-text-muted' }
    case MEMBERSHIP_STATUS.Cancelled:
      return { label: 'Đã hủy', colorClass: 'text-status-danger' }
    default:
      return { label: 'Không xác định', colorClass: 'text-text-muted' }
  }
}

/** Statuses that claim a period is still running or ahead. */
const OPEN_STATUSES: string[] = [
  MEMBERSHIP_STATUS.Active,
  MEMBERSHIP_STATUS.Upcoming,
  MEMBERSHIP_STATUS.PendingPayment,
]

/**
 * Screen: M04 · Gói thành viên của tôi | UC15 | Figma: 04 · Role — Member (36:209)
 */
export function MyMembershipsPage({ onNavigate, onLoggedOut }: MyMembershipsPageProps) {
  const {
    plans,
    plansStatus,
    reloadPlans,
    membershipHistory,
    membershipSummary,
    membershipsStatus,
    reloadMemberships,
  } = useMemberPortal()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void reloadMemberships()
      void reloadPlans()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [reloadMemberships, reloadPlans])

  const pendingPayments = membershipHistory.filter(
    (item) => item.status === MEMBERSHIP_STATUS.PendingPayment,
  )
  const fits = (days: number) => days <= membershipSummary.maxAdditionalDays
  const suggestedPlan =
    plans.find((plan) => plan.durationDays === 90 && fits(plan.durationDays)) ??
    plans.find((plan) => fits(plan.durationDays))

  const nextStartIso = membershipSummary.chainEndDateIso
    ? addDaysIso(membershipSummary.chainEndDateIso, 1)
    : null

  return (
    <MemberPortalLayout
      activeNav="memberships"
      title="GÓI THÀNH VIÊN CỦA TÔI"
      subtitle="Theo dõi gói đang hiệu lực, gói nối tiếp (trần tối đa 180 ngày) và lịch sử gia hạn."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {membershipsStatus === 'loading' ? (
        <p role="status" className="font-sans text-[14px] text-text-secondary">
          Đang tải gói thành viên của bạn...
        </p>
      ) : membershipsStatus === 'error' ? (
        <InlineBanner
          variant="error"
          title="Không tải được gói thành viên"
          description="Dữ liệu gói hiện không đọc được từ máy chủ. Vui lòng thử lại."
          actionLabel="Thử lại"
          onAction={() => void reloadMemberships()}
        />
      ) : (
      <>
      {pendingPayments.length > 0 && (
        <InlineBanner
          variant="warning"
          title="Có gói đang chờ thanh toán"
          actionLabel="Mở đơn thanh toán VietQR"
          onAction={() => onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderType: 'MEMBERSHIP' })}
          description={`${pendingPayments
            .map((item) => `${item.title} (${formatVnd(item.amountVnd)})`)
            .join(', ')}. Gói chưa thanh toán không được tính là đang hiệu lực hay nối tiếp.`}
        />
      )}

      {/* Top 2 Summary Cards (Figma 36:209) */}
      <section className="grid grid-cols-1 gap-[20px] lg:grid-cols-2">
        {/* Active Plan Card */}
        <div className="flex flex-col items-start justify-between gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]">
          <div className="flex w-full flex-col gap-[10px]">
            <div className="flex w-full items-center justify-between gap-2">
              <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange">
                GÓI ĐANG HIỆU LỰC
              </span>
              {membershipSummary.activePlanName ? (
                <StatusDot
                  tone="success"
                  label={`Còn ${membershipSummary.remainingDays} ngày`}
                />
              ) : (
                <StatusDot tone="muted" label="Chưa có gói" />
              )}
            </div>

            <h2 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary">
              {membershipSummary.activePlanName ?? 'CHƯA CÓ GÓI HIỆU LỰC'}
            </h2>

            <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
              {membershipSummary.activeStartDateIso && membershipSummary.activeEndDateIso
                ? `Tự tập hạ tầng · ${formatMembershipDate(membershipSummary.activeStartDateIso)} – ${formatMembershipDate(membershipSummary.activeEndDateIso)} · Không tự gia hạn`
                : 'Chọn một gói bên dưới để bắt đầu sử dụng toàn bộ hạ tầng tự tập.'}
            </p>
          </div>

          <Button
            type="button"
            variant="primary"
            disabled={!suggestedPlan}
            onClick={() => {
              if (suggestedPlan) {
                onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: suggestedPlan.id })
              }
            }}
          >
            MUA THÊM GÓI NỐI TIẾP
          </Button>
        </div>

        {/* Consecutive Chain & 180-Day Cap Card */}
        <div className="flex flex-col items-start justify-between gap-[14px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]">
          <div className="flex flex-col gap-[8px]">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted">
              GÓI NỐI TIẾP &amp; TRẦN {membershipSummary.capDays} NGÀY
            </span>
            <h2 className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
              Còn mua thêm được {membershipSummary.maxAdditionalDays} ngày
            </h2>
            <p className="font-sans text-[13px] font-normal leading-[1.55] text-text-secondary">
              Tổng thời hạn từ hôm nay đến ngày hết hạn cuối không vượt quá{' '}
              {membershipSummary.capDays} ngày (BR-10).
              {nextStartIso
                ? ` Gói mua mới sẽ tự động nối tiếp từ ${formatMembershipDate(nextStartIso)}.`
                : ' Gói mua mới sẽ có hiệu lực ngay từ hôm nay.'}
            </p>
            {membershipSummary.upcomingPlanName && membershipSummary.upcomingStartDateIso && (
              <p className="font-sans text-[13px] font-medium text-brand-orange">
                Gói nối tiếp hiện có: {membershipSummary.upcomingPlanName} (từ{' '}
                {formatMembershipDate(membershipSummary.upcomingStartDateIso)} đến{' '}
                {formatMembershipDate(membershipSummary.upcomingEndDateIso ?? '')})
              </p>
            )}
          </div>
          <p className="font-sans text-[12px] font-medium text-text-muted">
            {isMembershipPurchaseAvailable
              ? 'Nhắc hết hạn tự động trước 7 ngày qua ứng dụng và email (FR-1.13).'
              : 'Nhắc trước ngày hết hạn 7 ngày (FR-1.13) là tính năng dự kiến, chưa khả dụng.'}
          </p>
        </div>
      </section>

      {/* Selling Membership Plans Catalog (UC15 Step 1) */}
      <section className="flex flex-col gap-[16px]">
        <div className="flex flex-col gap-[4px]">
          <h2 className="font-display text-[20px] font-bold uppercase leading-[1.25] text-text-primary">
            CHỌN GÓI THÀNH VIÊN ĐANG BÁN
          </h2>
          <p className="font-sans text-[13px] text-text-secondary">
            Đăng ký gói tự tập độc lập với lớp học (BR-1).{' '}
            {isMembershipPurchaseAvailable
              ? 'Thanh toán tự động qua VietQR 24/7.'
              : 'Thanh toán VietQR là tính năng dự kiến, chưa khả dụng; hiện chỉ xem trước được giá và ngày hiệu lực.'}
          </p>
        </div>

        {plansStatus === 'loading' ? (
          <p role="status" className="font-sans text-[13px] text-text-secondary">
            Đang tải danh sách gói...
          </p>
        ) : plansStatus === 'error' ? (
          <InlineBanner
            variant="error"
            title="Không tải được danh sách gói"
            description="Vui lòng thử lại."
            actionLabel="Thử lại"
            onAction={() => void reloadPlans()}
          />
        ) : plans.length === 0 ? (
          <p role="status" className="font-sans text-[13px] text-text-secondary">
            Hiện chưa có gói thành viên nào đang bán.
          </p>
        ) : (
        <div className="grid grid-cols-1 gap-[20px] md:grid-cols-3">
          {plans.map((plan) => {
            const exceedsCap = plan.durationDays > membershipSummary.maxAdditionalDays
            return (
              <div
                key={plan.id}
                className="flex flex-col justify-between gap-[18px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]"
              >
                <div className="flex flex-col gap-[8px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange">
                      {plan.durationDays} NGÀY
                    </span>
                    {plan.badge && (
                      <span className="rounded-[2px] border border-brand-orange/40 bg-brand-orange/10 px-2 py-0.5 font-sans text-[11px] font-semibold text-brand-orange">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                    {plan.name}
                  </h3>
                  <p className="font-display text-[28px] font-bold leading-[1.2] text-text-primary">
                    {formatVnd(plan.priceVnd)}
                  </p>
                  <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
                    {plan.description}
                  </p>
                </div>

                <div className="flex flex-col gap-[8px]">
                  <Button
                    type="button"
                    variant={exceedsCap ? 'secondary' : 'primary'}
                    fullWidth
                    disabled={exceedsCap}
                    onClick={() =>
                      onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
                    }
                  >
                    {exceedsCap ? `VƯỢT TRẦN ${membershipSummary.capDays} NGÀY` : 'CHỌN MUA GÓI'}
                  </Button>
                  {exceedsCap && (
                    <p className="font-sans text-[12px] text-status-warning">
                      Bạn chỉ có thể mua thêm tối đa {membershipSummary.maxAdditionalDays} ngày.
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        )}
      </section>

      {/* Membership History & Adjustments Table (Figma 36:209 bottom card) */}
      <section className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] px-[28px] py-[24px] backdrop-blur-[8px]">
        <h2 className="font-display text-[20px] font-bold uppercase leading-[1.25] text-text-primary">
          {env.useMockApi ? 'LỊCH SỬ GÓI & CỘNG BÙ NGÀY' : 'LỊCH SỬ GÓI'}
        </h2>
        {!env.useMockApi && (
          <p className="font-sans text-[12px] text-text-muted">
            Lịch sử cộng bù ngày và phương thức thanh toán chưa được hiển thị tại đây.
          </p>
        )}
        {membershipHistory.length === 0 && (
          <p className="font-sans text-[13px] text-text-secondary">
            Bạn chưa có gói thành viên nào.
          </p>
        )}

        <div className="divide-y divide-[rgba(255,255,255,0.06)]">
          {membershipHistory.map((item) => {
            const statusDisplay = getStatusDisplay(item.status)
            // The stored status is shown as returned; date validity is stated separately.
            const isPastEndDate =
              !env.useMockApi &&
              OPEN_STATUSES.includes(item.status) &&
              Boolean(item.endDateIso) &&
              (item.endDateIso ?? '') < todayInVietnamIso()
            return (
              <div
                key={item.id}
                className="grid grid-cols-1 gap-2 py-[14px] font-sans text-[13px] sm:grid-cols-12 sm:items-center"
              >
                <span className="font-medium text-text-primary sm:col-span-4">{item.title}</span>
                <span className="text-text-secondary sm:col-span-3">{item.periodLabel}</span>
                <span className="text-text-secondary sm:col-span-3">
                  {formatVnd(item.amountVnd)}
                  {item.paymentNote && ` (${item.paymentNote})`}
                </span>
                <span
                  className={`font-semibold sm:col-span-2 sm:text-right ${
                    isPastEndDate ? 'text-text-muted' : statusDisplay.colorClass
                  }`}
                >
                  {statusDisplay.label}
                  {isPastEndDate && (
                    <span className="block font-medium text-status-warning">Đã quá ngày hết hạn</span>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </section>
      </>
      )}
    </MemberPortalLayout>
  )
}
