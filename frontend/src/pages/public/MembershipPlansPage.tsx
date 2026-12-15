import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import heroPlansPhoto from '@/assets/images/hero-plans.jpg'
import { MembershipPlanCards } from '@/components/domain/MembershipPlanCards'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
import { AthleticPageHero, ScrollProgressBar } from '@/components/ui/motion/ScrollCraft'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { isMembershipPurchaseAvailable } from '@/features/membership/api/membershipApi'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { cn } from '@/utils/cn'

export interface MembershipPlansPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

const PLAN_FAQ = [
  {
    q: 'Đăng ký lớp học theo khóa có cần mua gói thành viên không?',
    a: 'Không. Gói thành viên và lớp học cùng HLV tách biệt hoàn toàn, bạn chỉ mua dịch vụ mình cần.',
  },
  {
    q: 'Mua thêm gói khi gói cũ còn hạn thì tính ngày thế nào?',
    a: 'Gói mới nối tiếp sau ngày hết hạn của gói hiện tại. Tổng thời hạn còn lại không vượt trần trung tâm cấu hình, mặc định 180 ngày.',
  },
  {
    q: 'Gói có tự động trừ tiền gia hạn mỗi tháng không?',
    a: 'Không. Bạn thanh toán một lần qua VietQR hoặc tại quầy, hệ thống chỉ gửi nhắc trước ngày hết hạn 7 ngày.',
  },
] as const

/**
 * Screen: P04 · Bảng giá gói thành viên | UC19, UC15
 */
export function MembershipPlansPage({ onNavigate }: MembershipPlansPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { plans, plansStatus, reloadPlans } = useMemberPortal()
  const [openFaq, setOpenFaq] = useState<number>(0)

  useEffect(() => {
    const timer = window.setTimeout(() => void reloadPlans(), 0)
    return () => window.clearTimeout(timer)
  }, [reloadPlans])

  const isStaff = Boolean(session) && session?.user.role !== USER_ROLE.Member

  return (
    <PublicLayout activeNav="plans" onNavigate={onNavigate}>
      <ScrollProgressBar />

      <AthleticPageHero
        imageSrc={heroPlansPhoto}
        imageAlt="Khu vực tập tự do tại Kinetra Sports Center"
        imagePosition="center center"
        title="GÓI THÀNH VIÊN"
        accentSubtitle="30 · 90 · 180 NGÀY"
      />

      {/* Plans Grid */}
      <section className="border-b border-white/[0.08] px-6 py-[64px] lg:px-[80px]">
        {plansStatus === 'loading' ? (
          <div className="mx-auto max-w-[1280px]">
            <CardGridSkeleton count={3} columns={3} label="Đang tải bảng giá..." />
          </div>
        ) : plansStatus === 'error' ? (
          <InlineBanner
            variant="error"
            title="Không tải được bảng giá"
            description="Vui lòng kiểm tra kết nối mạng và thử lại."
            actionLabel="Thử lại"
            onAction={() => void reloadPlans()}
            className="mx-auto max-w-[1280px]"
          />
        ) : plans.length === 0 ? (
          <p role="status" className="text-center font-sans text-[14px] text-text-secondary">
            Hiện chưa có gói thành viên nào đang bán.
          </p>
        ) : (
          <MembershipPlanCards
            plans={plans}
            isStaff={isStaff}
            staffNotice="Nhân sự chỉ xem bảng giá"
            ctaLabel={isMembershipPurchaseAvailable ? 'ĐĂNG KÝ GÓI' : 'CHỌN GÓI'}
            notchBgClass="bg-bg-canvas"
            showPolicyNote
            className="mx-auto max-w-[1280px]"
            onSelectPlan={(plan) =>
              isAuthenticated
                ? onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
                : onNavigate(ROUTES.AUTH.LOGIN, {
                    returnTo: `${ROUTES.MEMBER.MEMBERSHIP_CHECKOUT}?planId=${encodeURIComponent(plan.id)}`,
                  })
            }
          />
        )}
      </section>

      {/* Interactive Accordion FAQ */}
      <section className="px-6 py-[64px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[920px] flex-col gap-[24px]">
          <h2 className="font-display text-[26px] font-bold tracking-[-0.02em] text-text-primary">
            Câu hỏi thường gặp
          </h2>
          <div className="divide-y divide-white/[0.08] overflow-hidden rounded-[10px] border border-white/[0.09] bg-[#101013]">
            {PLAN_FAQ.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-white/[0.03]"
                  >
                    <span className="font-sans text-[14px] font-medium text-text-primary">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={cn(
                        'size-4 shrink-0 text-text-muted transition-transform duration-200',
                        isOpen && 'rotate-180 text-brand-orange',
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 font-sans text-[13.5px] leading-[1.65] text-text-secondary">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
