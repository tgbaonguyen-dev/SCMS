import { motion } from 'motion/react'
import boltIcon from '@/assets/icons/kinetra-bolt.svg'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { BorderBeam } from '@/components/ui/motion/BorderBeam'
import { SpotlightCard } from '@/components/ui/motion/SpotlightCard'
import type { MembershipPlan } from '@/features/membership/types/membership.types'
import { cn } from '@/utils/cn'
import { formatVnd } from '@/utils/currency'

export interface MembershipPlanCardsProps {
  plans: readonly MembershipPlan[]
  onSelectPlan: (plan: MembershipPlan) => void
  isStaff?: boolean
  staffNotice?: string
  ctaLabel?: string
  /** Optional cap limit (used in Member Portal when member already holds active days) */
  maxAdditionalDays?: number
  capDays?: number
  /** Background color behind cards so semicircular ticket notches blend seamlessly */
  notchBgClass?: string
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
  notchBgClass = 'bg-bg-canvas',
  showPolicyNote = false,
  className,
}: MembershipPlanCardsProps) {
  const baseDailyRate =
    plans.length > 0
      ? Math.max(...plans.map((p) => p.priceVnd / Math.max(1, p.durationDays)))
      : 0

  return (
    <div className={cn('flex flex-col gap-6', className)}>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {plans.map((plan, idx) => {
          const exceedsCap =
            typeof maxAdditionalDays === 'number' && plan.durationDays > maxAdditionalDays
          const isFeatured = plan.durationDays === 90 && !exceedsCap
          const perDay = Math.round(plan.priceVnd / Math.max(1, plan.durationDays) / 100) * 100
          const rawDaily = plan.priceVnd / Math.max(1, plan.durationDays)
          const savingsPct =
            baseDailyRate > 0 ? Math.round((1 - rawDaily / baseDailyRate) * 100) : 0

          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="h-full"
            >
              <SpotlightCard
                spotlightColor={
                  isFeatured ? 'rgba(255, 122, 0, 0.22)' : 'rgba(255, 122, 0, 0.11)'
                }
                className={cn(
                  'group relative h-full overflow-hidden rounded-[4px] transition-transform duration-200 hover:-translate-y-1',
                  isFeatured
                    ? 'border border-brand-orange/80 bg-[linear-gradient(155deg,#19120c_0%,#0e0e11_48%,#0a0a0c_100%)] shadow-[0_20px_50px_-22px_rgba(255,122,0,0.45)]'
                    : 'border border-border-default bg-[#0c0c0e] hover:border-border-strong',
                )}
              >
                {isFeatured && <BorderBeam durationSeconds={7} className="rounded-[4px]" />}

                {/* Top luminous accent edge */}
                <div
                  aria-hidden="true"
                  className={cn(
                    'h-[3px] w-full',
                    isFeatured
                      ? 'bg-gradient-to-r from-brand-orange via-[#ff9d42] to-brand-orange'
                      : 'bg-white/[0.06] transition-colors group-hover:bg-brand-orange/45',
                  )}
                />

                {/* Oversized architectural duration watermark */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute -top-2 right-4 select-none font-display text-[92px] font-bold leading-none tracking-[-0.04em] tabular-nums',
                    isFeatured ? 'text-brand-orange/[0.09]' : 'text-white/[0.035]',
                  )}
                >
                  {plan.durationDays}
                </span>

                <article className="relative flex h-full flex-col justify-between">
                  {/* Upper Pass Section */}
                  <div className="flex flex-col gap-5 px-7 pt-6 pb-6">
                    <div className="flex min-h-[24px] items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <img
                          src={boltIcon}
                          alt=""
                          width={13}
                          height={13}
                          className={cn('shrink-0', !isFeatured && 'opacity-65')}
                        />
                        <span
                          className={cn(
                            'font-sans text-[11px] font-semibold tracking-[0.14em] tabular-nums uppercase',
                            isFeatured ? 'text-brand-orange' : 'text-text-muted',
                          )}
                        >
                          PASS · {plan.durationDays}D
                        </span>
                      </div>

                      {isFeatured && (
                        <span className="rounded-[2px] border border-brand-orange/50 bg-[#1a1109] px-2 py-0.5 font-sans text-[10.5px] font-semibold tracking-[0.08em] text-brand-orange uppercase">
                          Phổ biến
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <h3 className="font-sans text-[15px] font-medium text-text-secondary">
                        {plan.name}
                      </h3>
                      <div className="flex items-baseline gap-2">
                        <span className="font-display text-[38px] font-bold leading-none tracking-[-0.02em] tabular-nums text-text-primary sm:text-[42px]">
                          <AnimatedVnd value={plan.priceVnd} />
                        </span>
                        <span className="font-sans text-[13px] font-medium tabular-nums text-text-muted">
                          / {plan.durationDays} ngày
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-[12.5px] tabular-nums">
                        <span className="text-text-muted">~{formatVnd(perDay)} / ngày</span>
                        {savingsPct >= 5 && (
                          <span className="font-semibold text-brand-orange">
                            · Tiết kiệm {savingsPct}%
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Perforated Ticket Tear-Line with Semicircular Notches */}
                  <div className="relative flex items-center" aria-hidden="true">
                    <span
                      className={cn(
                        'absolute -left-[10px] h-[20px] w-[20px] rounded-full border-r',
                        isFeatured ? 'border-brand-orange/50' : 'border-border-default',
                        notchBgClass,
                      )}
                    />
                    <div className="mx-4 w-full border-t border-dashed border-white/[0.12]" />
                    <span
                      className={cn(
                        'absolute -right-[10px] h-[20px] w-[20px] rounded-full border-l',
                        isFeatured ? 'border-brand-orange/50' : 'border-border-default',
                        notchBgClass,
                      )}
                    />
                  </div>

                  {/* Lower Ticket Stub */}
                  <div className="flex flex-1 flex-col justify-between gap-5 px-7 pt-5 pb-7">
                    <p className="font-sans text-[13.5px] leading-[1.6] text-text-secondary">
                      {plan.description}
                    </p>

                    <div className="flex flex-col gap-2">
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
                          variant={isFeatured ? 'primary' : 'secondary'}
                          fullWidth
                          data-testid={`buy-plan-${plan.id}`}
                          disabled={exceedsCap}
                          onClick={() => onSelectPlan(plan)}
                        >
                          {exceedsCap ? `TỐI ĐA ${capDays} NGÀY` : ctaLabel}
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              </SpotlightCard>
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
