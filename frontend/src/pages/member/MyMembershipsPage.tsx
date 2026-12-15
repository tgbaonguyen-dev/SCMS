import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useEffect } from 'react'
import { motion } from 'motion/react'
import { MembershipPlanCards } from '@/components/domain/MembershipPlanCards'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton, DetailPanelSkeleton } from '@/components/ui/Skeleton'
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

  return (
    <MemberPortalLayout
      activeNav="memberships"
      title="Gói Của Tôi"
      subtitle=""
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {membershipsStatus === 'loading' ? (
        <DetailPanelSkeleton sections={1} label="Đang tải gói thành viên của bạn..." />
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

      {/* Active Kinetra Club Pass Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.03, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md"
      >
        <div className="h-[2px] w-full bg-gradient-to-r from-brand-orange/80 via-brand-orange/25 to-transparent" />
        <div className="flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="whitespace-nowrap font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-orange">
                Kinetra Club Pass
              </span>
              {membershipSummary.activePlanName ? (
                <StatusDot
                  tone="success"
                  label={`Còn ${membershipSummary.remainingDays} ngày`}
                  className="shrink-0 whitespace-nowrap tabular-nums"
                />
              ) : (
                <StatusDot tone="muted" label="Chưa có gói" className="shrink-0 whitespace-nowrap" />
              )}
            </div>

            <h2 className="font-display text-[28px] font-bold leading-[1.18] tracking-[-0.02em] text-text-primary sm:text-[32px]">
              {membershipSummary.activePlanName ?? 'Chưa có gói hiệu lực'}
            </h2>

            <p className="font-sans text-[13px] font-medium leading-[1.5] tabular-nums text-text-secondary">
              {membershipSummary.activeStartDateIso && membershipSummary.activeEndDateIso
                ? `Tập tự do · ${formatMembershipDate(membershipSummary.activeStartDateIso)} – ${formatMembershipDate(membershipSummary.activeEndDateIso)} · Không tự gia hạn`
                : 'Chọn một gói bên dưới để bắt đầu tập tự do.'}
            </p>

            {membershipSummary.upcomingPlanName && membershipSummary.upcomingStartDateIso && (
              <p className="mt-1 inline-flex w-fit items-center rounded-md border border-brand-orange/25 bg-brand-orange/[0.08] px-3 py-1 font-sans text-[12px] font-medium tabular-nums text-amber-300">
                Gói nối tiếp: {membershipSummary.upcomingPlanName} (
                {formatMembershipDate(membershipSummary.upcomingStartDateIso)} –{' '}
                {formatMembershipDate(membershipSummary.upcomingEndDateIso ?? '')})
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-start gap-2.5 sm:items-end">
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
            {membershipSummary.activeEndDateIso && (
              <span className="font-mono text-[11px] uppercase tracking-[0.04em] tabular-nums text-text-muted">
                Hết hạn {formatMembershipDate(membershipSummary.activeEndDateIso)}
              </span>
            )}
          </div>
        </div>
      </motion.section>

      {/* Selling Membership Plans Catalog (UC15 Step 1) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
            Chọn gói thành viên đang bán
          </h2>
          <p className="font-sans text-[13px] text-text-secondary">
            Đăng ký gói thành viên độc lập với lớp học.{' '}
            {isMembershipPurchaseAvailable
              ? 'Thanh toán tự động qua VietQR 24/7.'
              : 'Thanh toán VietQR là tính năng dự kiến, chưa khả dụng; hiện chỉ xem trước được giá và ngày hiệu lực.'}
          </p>
        </div>

        {plansStatus === 'loading' ? (
          <CardGridSkeleton count={3} columns={3} label="Đang tải danh sách gói..." />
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
          <MembershipPlanCards
            plans={plans}
            maxAdditionalDays={membershipSummary.maxAdditionalDays}
            capDays={membershipSummary.capDays}
            showPolicyNote
            ctaLabel="ĐĂNG KÝ GÓI"
            notchBgClass="bg-bg-canvas"
            onSelectPlan={(plan) =>
              onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
            }
          />
        )}
      </section>

      {/* Membership History & Adjustments Table */}
      <motion.section
        aria-labelledby="membership-history-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-6 py-5 backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="membership-history-heading" className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
            {env.useMockApi ? 'Lịch sử gói & cộng bù ngày' : 'Lịch sử gói'}
          </h2>
          {!env.useMockApi && (
            <span className="font-sans text-[12px] text-text-muted">
              Lịch sử cộng bù ngày và phương thức thanh toán chưa hiển thị tại đây.
            </span>
          )}
        </div>
        {membershipHistory.length === 0 && (
          <p className="font-sans text-[13px] text-text-secondary">
            Bạn chưa có gói thành viên nào.
          </p>
        )}

        <PaginatedRows rows={membershipHistory}>
          {(pageRows) => (
            <div className="divide-y divide-dashed divide-white/[0.08]">
              {pageRows.map((item) => {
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
                    className="grid grid-cols-1 gap-2 py-3.5 font-sans text-[13px] sm:grid-cols-12 sm:items-center"
                  >
                    <span className="font-medium text-text-primary sm:col-span-4">{item.title}</span>
                    <span className="whitespace-nowrap tabular-nums text-text-secondary sm:col-span-3">
                      {item.periodLabel}
                    </span>
                    <span className="whitespace-nowrap tabular-nums text-text-secondary sm:col-span-3">
                      {formatVnd(item.amountVnd)}
                      {item.paymentNote && ` (${item.paymentNote})`}
                    </span>
                    <span
                      className={`whitespace-nowrap font-semibold sm:col-span-2 sm:text-right ${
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
          )}
        </PaginatedRows>
      </motion.section>
      </>
      )}
    </MemberPortalLayout>
  )
}
