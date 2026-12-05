import { useEffect } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { isMembershipPurchaseAvailable } from '@/features/membership/api/membershipApi'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatVnd } from '@/utils/currency'

export interface MembershipPlansPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

const PLAN_FAQ = [
  {
    q: 'Mua gói thành viên có bắt buộc khi muốn đăng ký lớp học theo khóa không?',
    a: 'Không (BR-1). Gói thành viên tự tập và lớp học trọn khóa cùng Coach hoàn toàn độc lập — bạn chỉ mua đúng dịch vụ mình cần.',
  },
  {
    q: 'Mua thêm gói khi gói cũ chưa hết hạn thì tính ngày như thế nào?',
    a: 'Gói mới tự động nối tiếp bắt đầu từ ngày kế tiếp ngày hết hạn của gói hiện tại, với tổng thời hạn còn lại tối đa không vượt quá 180 ngày (BR-10).',
  },
  {
    q: 'Gói thành viên có tự động trừ tiền gia hạn hàng tháng không?',
    a: isMembershipPurchaseAvailable
      ? 'Không. Kinetra chỉ thu một lần qua VietQR hoặc tiền mặt tại quầy và nhắc bạn trước ngày hết hạn 7 ngày.'
      : 'Không. Gói chỉ thu một lần và không tự gia hạn. Dự kiến thanh toán qua VietQR hoặc tiền mặt tại quầy, kèm nhắc trước ngày hết hạn 7 ngày.',
  },
] as const

/**
 * Screen: P04 · Bảng giá gói thành viên | UC19, UC15 | Figma: 03 · Website Screens (3:364)
 */
export function MembershipPlansPage({ onNavigate }: MembershipPlansPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { plans, plansStatus, reloadPlans } = useMemberPortal()

  // Re-read on each visit so stopped or removed plans disappear and prices are current.
  useEffect(() => {
    const timer = window.setTimeout(() => void reloadPlans(), 0)
    return () => window.clearTimeout(timer)
  }, [reloadPlans])

  const isStaff = Boolean(session) && session?.user.role !== USER_ROLE.Member

  return (
    <PublicLayout activeNav="plans" onNavigate={onNavigate}>
      {/* Header */}
      <section className="border-b border-border-divider bg-[#0b0b0b] px-6 py-[56px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[14px]">
          <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
            Gói thành viên hạ tầng · Tự tập không giới hạn
          </p>
          <h1 className="font-display text-[36px] font-bold leading-[1.2] uppercase sm:text-[44px]">
            <span className="font-medium text-brand-orange">BẢNG GIÁ GÓI · </span>
            <span className="text-text-primary">NỐI TIẾP TỐI ĐA 180 NGÀY</span>
          </h1>
          <p className="max-w-[780px] font-sans text-[15px] leading-[1.6] text-text-secondary">
            Toàn quyền sử dụng khu tự tập Gym, Sàn Functional và Hồ bơi 25m trong suốt giờ mở cửa.{' '}
            {isMembershipPurchaseAvailable
              ? 'Thanh toán VietQR tự động kích hoạt trong vài giây và phát hành biên nhận PDF khổ A5.'
              : 'Thanh toán gói trực tuyến chưa mở: thành viên xem trước được giá và ngày hiệu lực. Thanh toán VietQR và biên nhận PDF là tính năng dự kiến.'}
          </p>
        </div>
      </section>

      {/* Plans Grid (Figma 3:370) */}
      <section className="border-b border-border-divider px-6 py-[64px] lg:px-[80px]">
        {plansStatus === 'loading' ? (
          <p role="status" className="text-center font-sans text-[14px] text-text-secondary">
            Đang tải bảng giá...
          </p>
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
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-[24px] lg:grid-cols-3">
          {plans.map((plan) => {
            const isHighlighted = plan.durationDays === 90
            const perDay = Math.round(plan.priceVnd / plan.durationDays / 100) * 100

            return (
              <article
                key={plan.id}
                className={`flex flex-col justify-between gap-[20px] rounded-[4px] bg-[#080808] p-[28px] ${
                  isHighlighted ? 'border-2 border-brand-orange' : 'border border-border-divider'
                }`}
              >
                <div className="flex flex-col gap-[12px]">
                  <span
                    className={`font-sans text-[12px] font-semibold tracking-[0.48px] uppercase ${
                      isHighlighted ? 'text-brand-orange' : 'text-text-muted'
                    }`}
                  >
                    {plan.badge ?? 'LINH HOẠT'}
                  </span>
                  <h2 className="font-display text-[24px] font-bold text-text-primary">
                    {plan.name}
                  </h2>
                  <p className="font-display text-[32px] font-bold leading-[1.2] text-text-primary">
                    {formatVnd(plan.priceVnd)}
                  </p>
                  <p className="font-sans text-[13px] font-medium text-text-muted">
                    Thời hạn {plan.durationDays} ngày · ~{formatVnd(perDay)} / ngày
                  </p>

                  <div className="my-1 h-px w-full bg-white/10" />

                  <ul className="flex flex-col gap-[10px] font-sans text-[13px] leading-[1.55] text-text-secondary">
                    <li className="flex items-start gap-[10px]">
                      <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                      <span>{plan.description}</span>
                    </li>
                    <li className="flex items-start gap-[10px]">
                      <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                      <span>Ghi nhận lượt vào nhanh tại quầy lễ tân suốt 7 ngày/tuần</span>
                    </li>
                    <li className="flex items-start gap-[10px]">
                      <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                      <span>
                        Mua nối tiếp cộng dồn tối đa 180 ngày · Cộng bù ngày nếu khu tập bảo trì
                      </span>
                    </li>
                    <li className="flex items-start gap-[10px]">
                      <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                      <span>
                        {isMembershipPurchaseAvailable
                          ? 'VietQR xác nhận tức thì · Xuất biên nhận nội bộ PDF khổ A5'
                          : 'Dự kiến: thanh toán VietQR và biên nhận PDF khổ A5 (chưa khả dụng)'}
                      </span>
                    </li>
                  </ul>
                </div>

                {isStaff ? (
                  <p className="rounded-[3px] border border-border-subtle bg-bg-surface px-3 py-2.5 text-center font-sans text-[12px] text-text-muted">
                    Nhân sự chỉ xem bảng giá (UC19)
                  </p>
                ) : (
                  <Button
                    type="button"
                    variant={isHighlighted ? 'primary' : 'secondary'}
                    fullWidth
                    onClick={() =>
                      isAuthenticated
                        ? onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
                        : onNavigate(ROUTES.AUTH.LOGIN)
                    }
                  >
                    {isMembershipPurchaseAvailable ? 'MUA GÓI VIETQR' : 'CHỌN GÓI'}
                  </Button>
                )}
              </article>
            )
          })}
        </div>
        )}
      </section>

      {/* Rules & FAQ */}
      <section className="px-6 py-[64px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[24px]">
          <h2 className="font-display text-[26px] font-bold uppercase text-text-primary">
            ĐIỀU KHOẢN &amp; CÂU HỎI THƯỜNG GẶP
          </h2>
          <div className="grid grid-cols-1 gap-[18px] md:grid-cols-3">
            {PLAN_FAQ.map((item) => (
              <div
                key={item.q}
                className="flex flex-col gap-[10px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[22px]"
              >
                <h3 className="font-sans text-[14px] font-semibold leading-[1.45] text-text-primary">
                  {item.q}
                </h3>
                <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  )
}
