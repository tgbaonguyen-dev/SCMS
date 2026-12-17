import { motion } from 'motion/react'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import type { MembershipPlan } from '@/features/membership/types/membership.types'
import { cn } from '@/utils/cn'

export interface MembershipPlanCardsProps {
  plans: readonly MembershipPlan[]
  onSelectPlan: (plan: MembershipPlan) => void
  isStaff?: boolean
  staffNotice?: string
  ctaLabel?: string
  /** Optional cap limit (used in Member Portal when member already holds active days) */
  maxAdditionalDays?: number
  capDays?: number
  showPolicyNote?: boolean
  className?: string
}

export function MembershipPlanCards({
  plans,
  onSelectPlan,
  isStaff = false,
  staffNotice = 'Chế độ nhân sự · Chỉ xem bảng giá',
  ctaLabel = 'ĐĂNG KÝ GÓI',
  maxAdditionalDays,
  capDays,
  showPolicyNote = false,
  className,
}: MembershipPlanCardsProps) {
  return (
    <div className={cn('flex flex-col gap-6', className)}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {plans.map((plan, idx) => {
          const exceedsCap =
            typeof maxAdditionalDays === 'number' && plan.durationDays > maxAdditionalDays
          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              <article className="flex h-full flex-col gap-4 rounded-lg border border-white/10 bg-bg-surface p-6">
                <h3 className="font-display text-lg font-semibold text-text-primary">{plan.name}</h3>
                <p className="flex flex-wrap items-baseline gap-2 tabular-nums">
                  <span className="font-display text-2xl font-bold text-brand-orange">
                    <AnimatedVnd value={plan.priceVnd} />
                  </span>
                  <span className="text-sm text-text-secondary">/ {plan.durationDays} ngày</span>
                </p>
                {plan.description && (
                  <p className="text-sm leading-relaxed text-text-secondary">{plan.description}</p>
                )}
                <div className="mt-auto flex flex-col gap-2">
                  {exceedsCap && (
                    <p className="font-sans text-[12px] text-status-warning">
                      Bạn chỉ có thể mua thêm tối đa {maxAdditionalDays} ngày.
                    </p>
                  )}

                  {isStaff ? (
                    <p className="rounded-[3px] border border-border-subtle bg-bg-surface px-3 py-2.5 text-center font-sans text-[12px] text-text-muted">
                      {staffNotice}
                    </p>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      fullWidth
                      data-testid={`buy-plan-${plan.id}`}
                      disabled={exceedsCap}
                      onClick={() => onSelectPlan(plan)}
                    >
                      {exceedsCap ? (capDays ? `Vượt giới hạn ${capDays} ngày` : 'Vượt giới hạn') : ctaLabel}
                    </Button>
                  )}
                </div>
              </article>
            </motion.div>
          )
        })}
      </div>

      {showPolicyNote && (
        <p className="font-sans text-[13px] text-text-muted">
          Gói mới nối tiếp ngay sau gói hiện tại. {capDays && `Tổng thời hạn còn lại tối đa ${capDays} ngày. `}
          Hệ thống không tự gia hạn. Bạn nhận biên nhận sau khi thanh toán.
        </p>
      )}
    </div>
  )
}
