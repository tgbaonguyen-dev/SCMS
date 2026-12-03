import { useEffect, useState, type FormEvent } from 'react'
import classBannerBoxing from '@/assets/images/class-banner-boxing.png'
import heroVisual from '@/assets/images/login-visual.png'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import {
  getPublicCoachesApi,
  getPublicLandingApi,
  MOCK_OPENING_HOURS,
  type PublicCoachCardItem,
  type PublicOpeningHourItem,
} from '@/features/catalog/api/publicApi'
import {
  formatOrderedCoachTag,
  getCoachDisplayOrder,
  resolveCoachAvatar,
} from '@/features/catalog/utils/coachAvatar'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { isValidEmail, isValidOptionalPhone } from '@/lib/validation/common'

export interface LandingPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

const SPORTS_STRIP = [
  { label: 'BOXING', filter: 'Boxing' },
  { label: 'YOGA FLOW', filter: 'Yoga' },
  { label: 'BƠI LỘI 25M', filter: 'Bơi lội' },
  { label: 'HIIT', filter: 'HIIT' },
  { label: 'MAT PILATES', filter: 'Pilates' },
  { label: 'FUNCTIONAL', filter: 'Tất cả' },
] as const

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    tag: '30 GIÂY · EMAIL OTP',
    title: 'Đăng ký bằng Email & OTP',
    desc: 'Tạo tài khoản bằng Email chính chủ, xác minh mã OTP 6 số và khai báo mục tiêu tập luyện.',
  },
  {
    num: '02',
    tag: 'ĐỘC LẬP · KHÔNG ÉP GÓI',
    title: 'Chọn Gói hoặc Lớp phù hợp',
    desc: 'Lọc lớp theo môn, cấp độ, lịch khai giảng hoặc chọn gói thành viên tự tập 30 / 90 / 180 ngày (BR-1).',
  },
  {
    num: '03',
    tag: 'WEBHOOK TỰ ĐỘNG · 15 PHÚT',
    title: 'Quét VietQR xác nhận ngay',
    desc: 'Đơn giữ chỗ 15 phút, thanh toán VietQR tự động đồng bộ và phát hành biên nhận PDF khổ A5 tức thì.',
  },
  {
    num: '04',
    tag: 'NHẮC LỊCH TRƯỚC 2 GIỜ',
    title: 'Tập theo Đề cương & Coach',
    desc: 'Nhận kế hoạch tập chi tiết, thông báo bài tập về nhà và lịch buổi học tự động tránh ngày nghỉ lễ.',
  },
  {
    num: '05',
    tag: 'ĐÁNH GIÁ CÔNG KHAI 14 NGÀY',
    title: 'Theo dõi Kết quả & Đánh giá',
    desc: 'Xem lịch sử điểm danh, chỉ số cơ thể 15 thông số, nhận xét tiến độ và đánh giá lớp + Coach.',
  },
] as const

const WHY_CHOOSE_ITEMS = [
  {
    code: 'BR-01',
    title: 'Gói tự tập & Lớp học tách biệt 100%',
    desc: 'Học viên đăng ký lớp theo khóa không bắt buộc phải mua gói thành viên hạ tầng, và ngược lại.',
  },
  {
    code: 'BR-02',
    title: 'Chống trùng lịch & Đảm bảo sĩ số chuẩn',
    desc: 'Hệ thống kiểm tra tự động không trùng khung giờ học, giới hạn sĩ số theo sức chứa thực của từng phòng.',
  },
  {
    code: 'NFR-12',
    title: 'VietQR tự động 24/7 · Biên nhận PDF A5',
    desc: 'Xác nhận chuyển khoản thời gian thực trong cửa sổ giữ chỗ 15 phút, lưu trữ chứng từ minh bạch.',
  },
  {
    code: 'NFR-21',
    title: 'Bảo mật dữ liệu sức khỏe & Quyền riêng tư AI',
    desc: 'Khai báo sức khỏe PAR-Q+ và chỉ số cơ thể được phân quyền chặt chẽ; chỉ dùng cho AI khi bạn đồng ý.',
  },
] as const

/**
 * Screen: P01 · Landing Page — Hyperfit Aesthetic | UC19 | Figma: 02 · Landing Page (3:5)
 */
export function LandingPage({ onNavigate }: LandingPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { openClasses, plans } = useMemberPortal()
  const { showToast } = useToast()

  const isStaff =
    Boolean(session) && session?.user.role !== USER_ROLE.Member

  const [openingHours, setOpeningHours] = useState<PublicOpeningHourItem[]>(MOCK_OPENING_HOURS)
  const [featuredCoaches, setFeaturedCoaches] = useState<PublicCoachCardItem[]>([])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        getPublicLandingApi(controller.signal),
        getPublicCoachesApi({ page: 1, pageSize: 3 }, controller.signal),
      ]).then(([landingRes, coachesRes]) => {
        if (landingRes.status === 'fulfilled' && landingRes.value.openingHours.length > 0) {
          setOpeningHours(landingRes.value.openingHours)
        }
        if (coachesRes.status === 'fulfilled') {
          setFeaturedCoaches(coachesRes.value.items.slice(0, 3))
        }
      })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const featuredClasses = openClasses.slice(0, 3)

  // Consultation form state (Figma 16:117)
  const [consultName, setConsultName] = useState('')
  const [consultEmail, setConsultEmail] = useState('')
  const [consultPhone, setConsultPhone] = useState('')
  const [consultInterest, setConsultInterest] = useState('Lớp Boxing Nền Tảng / Đối kháng')
  const [consultConsent, setConsultConsent] = useState(true)
  const [consultError, setConsultError] = useState<string | null>(null)
  const [isShowreelPaused, setIsShowreelPaused] = useState(false)

  const handleConsultSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setConsultError(null)

    if (consultName.trim().length < 2) {
      setConsultError('Vui lòng nhập họ và tên tối thiểu 2 ký tự.')
      return
    }
    if (!isValidEmail(consultEmail.trim())) {
      setConsultError('Vui lòng nhập địa chỉ Email hợp lệ để nhận tư vấn và lịch học.')
      return
    }
    if (consultPhone.trim() && !isValidOptionalPhone(consultPhone.trim())) {
      setConsultError('Số điện thoại liên hệ phải gồm 10 chữ số và bắt đầu bằng số 0.')
      return
    }
    if (!consultConsent) {
      setConsultError('Vui lòng đánh dấu đồng ý để Kinetra liên hệ tư vấn.')
      return
    }

    showToast({
      variant: 'success',
      title: 'Đã ghi nhận yêu cầu tư vấn',
      description: `Lễ tân Kinetra sẽ gửi lộ trình "${consultInterest}" tới ${consultEmail.trim()} trong giờ mở cửa.`,
    })
    setConsultName('')
    setConsultEmail('')
    setConsultPhone('')
  }

  return (
    <PublicLayout activeNav="home" onNavigate={onNavigate}>
      {/* 1. HERO SECTION (Figma 3:9) */}
      <section className="relative min-h-[680px] w-full overflow-hidden border-b border-border-divider lg:min-h-[720px]">
        <img
          src={heroVisual}
          alt="Vận động viên tập luyện cường độ cao tại Kinetra Sports Center"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,8,8,0.92) 0%, rgba(8,8,8,0.72) 48%, rgba(8,8,8,0.34) 100%), linear-gradient(180deg, rgba(8,8,8,0.65) 0%, rgba(8,8,8,0.1) 30%, rgba(8,8,8,0.95) 100%)',
          }}
        />

        <div className="relative mx-auto flex min-h-[680px] max-w-[1440px] flex-col justify-between px-6 py-14 lg:min-h-[720px] lg:px-[80px] lg:py-[72px]">
          {/* HeroCopy (Figma 3:34) */}
          <div className="mt-6 flex max-w-[620px] flex-col items-start gap-[18px] lg:mt-12">
            <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
              Không ràng buộc · Tập đúng lộ trình
            </p>

            <h1 className="flex flex-col font-display text-[38px] leading-[1.08] uppercase sm:text-[52px] lg:text-[58px]">
              <span className="font-medium text-text-primary">TẬP LUYỆN BÀI BẢN</span>
              <span className="font-bold text-brand-orange">CHẠM ĐỈNH HIỆU SUẤT</span>
            </h1>

            <p className="max-w-[530px] font-sans text-[15px] leading-[1.6] text-text-secondary sm:text-[16px]">
              Hai lựa chọn độc lập cho mục tiêu của bạn: tự tập linh hoạt với gói thành viên theo
              thời hạn, hoặc đăng ký lớp trọn khóa chuẩn đề cương cùng đội ngũ Coach thực chiến.
            </p>

            <div className="flex flex-wrap items-center gap-[14px] pt-2">
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
              >
                KHÁM PHÁ LỚP ĐANG MỞ
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.PUBLIC.PLANS)}
              >
                XEM GÓI THÀNH VIÊN
              </Button>
            </div>
          </div>

          {/* Bottom Bar: Showreel indicator (18:54) + Callouts (3:46) */}
          <div className="mt-12 flex flex-col justify-between gap-6 pt-8 md:flex-row md:items-end">
            <button
              type="button"
              onClick={() => setIsShowreelPaused((prev) => !prev)}
              className="inline-flex w-fit cursor-pointer items-center gap-3 rounded-[4px] border border-[rgba(255,255,255,0.14)] bg-[rgba(12,12,12,0.78)] px-4 py-2.5 backdrop-blur-[8px] transition-colors hover:border-brand-orange"
            >
              <span className="font-sans text-[11px] font-bold text-brand-orange">
                {isShowreelPaused ? '▶' : '❚❚'}
              </span>
              <div className="flex flex-col items-start gap-1">
                <span className="font-sans text-[11px] font-semibold tracking-[0.36px] text-text-primary uppercase">
                  KINETRA CENTER · 5 KHU CHUYÊN BIỆT
                </span>
                <span className="block h-[2px] w-[148px] overflow-hidden bg-white/20">
                  <span
                    className={`block h-full bg-brand-orange transition-all ${
                      isShowreelPaused ? 'w-[40%]' : 'w-[68%]'
                    }`}
                  />
                </span>
              </div>
            </button>

            <div className="flex flex-wrap items-center gap-[28px]">
              <div className="flex items-center gap-[12px]">
                <span className="h-[34px] w-[3px] rounded-[2px] bg-brand-orange" />
                <div>
                  <p className="font-sans text-[11px] font-semibold tracking-[0.42px] text-text-muted uppercase">
                    ĐĂNG KÝ LỚP ĐỘC LẬP
                  </p>
                  <p className="font-sans text-[13px] font-semibold text-text-primary">
                    KHÔNG CẦN GÓI THÀNH VIÊN
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-[12px]">
                <span className="h-[34px] w-[3px] rounded-[2px] bg-brand-orange" />
                <div>
                  <p className="font-sans text-[11px] font-semibold tracking-[0.42px] text-text-muted uppercase">
                    THANH TOÁN VIETQR
                  </p>
                  <p className="font-sans text-[13px] font-semibold text-text-primary">
                    TỰ ĐỘNG XÁC NHẬN 24/7
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. SPORTS STRIP (Figma 3:59) */}
      <section className="border-b border-border-divider bg-[#0c0c0c] px-6 py-5 lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4">
          <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
            CÁC BỘ MÔN CHÍNH TẠI KINETRA:
          </span>
          <div className="flex flex-wrap items-center gap-6 sm:gap-9">
            {SPORTS_STRIP.map((sport) => (
              <button
                key={sport.label}
                type="button"
                onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES, { sport: sport.filter })}
                className="cursor-pointer font-display text-[18px] font-bold tracking-[0.4px] text-text-secondary uppercase transition-colors hover:text-brand-orange sm:text-[20px]"
              >
                {sport.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 3. FEATURED OPEN CLASSES & OPENING HOURS (UC19, Figma 3:67) */}
      <section className="border-b border-border-divider px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[36px]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="flex flex-col gap-[6px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                Lớp học theo khóa · Khai giảng liên tục
              </p>
              <h2 className="font-display text-[32px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[40px]">
                <span className="font-medium text-brand-orange">LỚP ĐANG MỞ</span> ĐĂNG KÝ NỔI BẬT
              </h2>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
            >
              XEM TẤT CẢ {openClasses.length} LỚP MỞ
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-[24px] lg:grid-cols-3">
            {featuredClasses.map((cls) => {
              const seatsLeft = Math.max(0, cls.capacity - cls.enrolledCount)
              const isFull = seatsLeft <= 0
              const isAlmostFull = !isFull && seatsLeft / cls.capacity <= 0.2
              return (
                <article
                  key={cls.id}
                  className="flex flex-col justify-between gap-[16px] rounded-[4px] border border-border-strong bg-[#0d0d0d] p-[24px] transition-transform duration-200 hover:-translate-y-0.5 hover:border-brand-orange/60"
                >
                  <div className="flex flex-col gap-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                        {cls.sportName} · {cls.level}
                      </span>
                      <StatusDot
                        tone={isFull ? 'danger' : isAlmostFull ? 'warning' : 'success'}
                        label={
                          isFull
                            ? `Đã đầy ${cls.enrolledCount}/${cls.capacity}`
                            : isAlmostFull
                              ? `Sắp đầy · ${seatsLeft}/${cls.capacity}`
                              : `Còn ${seatsLeft}/${cls.capacity} chỗ`
                        }
                      />
                    </div>
                    <h3 className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                      {cls.name}
                    </h3>
                    <p className="line-clamp-2 font-sans text-[14px] leading-[1.55] text-text-secondary">
                      {cls.totalSessions} buổi · {cls.outcome}
                    </p>
                    <div className="flex flex-col gap-1 font-sans text-[13px] font-medium">
                      <p className="text-text-primary">
                        Coach {cls.coachName} · {cls.scheduleRuleLabel}
                      </p>
                      <p className="text-text-muted">
                        {cls.roomName} · Khai giảng {formatDateVn(cls.startDateIso)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-[14px]">
                    <div className="h-px w-full bg-border-divider" />
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-display text-[26px] font-bold text-text-primary">
                        {cls.priceVnd === 0 ? '0 ₫' : formatVnd(cls.priceVnd)}
                      </span>
                      <Button
                        type="button"
                        variant={isFull ? 'secondary' : 'primary'}
                        onClick={() => onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: cls.id })}
                      >
                        {isFull ? 'ĐÃ ĐẦY CHỖ' : isStaff ? 'XEM CHI TIẾT' : 'ĐĂNG KÝ LỚP'}
                      </Button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {/* Opening Hours & Center Info Banner (UC19 FR-2.9) */}
          <div className="grid grid-cols-1 gap-[20px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] lg:grid-cols-[1fr_2fr] lg:items-center lg:p-[28px]">
            <div className="flex flex-col gap-1.5">
              <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                Lịch hoạt động trung tâm (FR-2.9)
              </span>
              <h3 className="font-display text-[22px] font-bold uppercase text-text-primary">
                GIỜ MỞ CỬA 7 NGÀY TRONG TUẦN
              </h3>
              <p className="font-sans text-[13px] leading-[1.55] text-text-secondary">
                Khu tự tập mở xuyên suốt giờ hoạt động. Các lớp học theo khóa tự động bỏ qua ngày
                nghỉ lễ của trung tâm.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {openingHours.map((item) => (
                <div
                  key={item.dayOfWeek}
                  className="flex flex-col gap-1 rounded-[4px] border border-border-divider bg-[#0b0b0b] px-3 py-2.5 text-center"
                >
                  <span className="font-sans text-[11px] font-semibold text-brand-orange uppercase">
                    {item.dayLabel}
                  </span>
                  <span className="font-sans text-[12px] font-medium text-text-primary">
                    {item.openTime}–{item.closeTime}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. MEMBERSHIP PLANS SECTION (Figma 3:364) */}
      <section className="border-b border-border-divider bg-[#0a0a0a] px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[32px]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="flex flex-col gap-[6px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                Gói thành viên hạ tầng
              </p>
              <h2 className="font-display text-[32px] font-bold leading-[1.2] uppercase sm:text-[40px]">
                <span className="font-medium text-brand-orange">TỰ TẬP LINH HOẠT · </span>
                <span className="text-text-primary">NỐI TIẾP TỐI ĐA 180 NGÀY</span>
              </h2>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.PLANS)}
            >
              XEM BẢNG GIÁ CHI TIẾT
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-[24px] lg:grid-cols-3">
            {plans.map((plan) => {
              const isHighlighted = plan.durationDays === 90
              const perDay = Math.round(plan.priceVnd / plan.durationDays / 100) * 100
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between gap-[18px] rounded-[4px] bg-[#080808] p-[28px] ${
                    isHighlighted
                      ? 'border-2 border-brand-orange'
                      : 'border border-border-divider'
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
                    <h3 className="font-display text-[22px] font-bold text-text-primary">
                      {plan.name}
                    </h3>
                    <p className="font-display text-[30px] font-bold leading-[1.2] text-text-primary">
                      {formatVnd(plan.priceVnd)}
                    </p>
                    <p className="font-sans text-[13px] font-medium text-text-muted">
                      ~{formatVnd(perDay)} / ngày
                    </p>

                    <div className="my-1 h-px w-full bg-white/10" />

                    <ul className="flex flex-col gap-[10px] font-sans text-[13px] text-text-secondary">
                      <li className="flex items-start gap-[10px]">
                        <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                        <span>{plan.description}</span>
                      </li>
                      <li className="flex items-start gap-[10px]">
                        <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                        <span>Mua nối tiếp cộng dồn tối đa 180 ngày · Không tự động trừ tiền</span>
                      </li>
                      <li className="flex items-start gap-[10px]">
                        <span className="mt-2 h-[2px] w-[8px] shrink-0 bg-brand-orange" />
                        <span>VietQR xác nhận tức thì · Xuất biên nhận PDF khổ A5</span>
                      </li>
                    </ul>
                  </div>

                  {isStaff ? (
                    <p className="rounded-[3px] border border-border-subtle bg-bg-surface px-3 py-2.5 text-center font-sans text-[12px] text-text-muted">
                      Chế độ nhân sự · Chỉ xem bảng giá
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
                      MUA GÓI VIETQR
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 5. COACHES SHOWCASE SECTION (Figma 3:97) */}
      <section className="border-b border-border-divider px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[32px]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="flex flex-col gap-[6px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                Đội ngũ huấn luyện viên · Đánh giá công khai
              </p>
              <h2 className="font-display text-[32px] font-bold leading-[1.2] uppercase sm:text-[40px]">
                <span className="font-medium text-text-primary">ĐỒNG HÀNH CÙNG </span>
                <span className="text-brand-orange">CHUYÊN GIA THỰC CHIẾN</span>
              </h2>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.COACHES)}
            >
              XEM HỒ SƠ ĐỘI NGŨ COACH
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-[24px] md:grid-cols-3">
            {[...featuredCoaches]
              .sort((a, b) => getCoachDisplayOrder(a) - getCoachDisplayOrder(b))
              .map((coach, idx) => (
                <article
                  key={coach.id}
                  onClick={() => onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: coach.id })}
                  className="group relative flex h-[440px] cursor-pointer flex-col justify-between overflow-hidden rounded-[4px] border border-border-strong bg-[#111]"
                >
                  <img
                    src={resolveCoachAvatar(coach)}
                    alt={coach.fullName}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/25 to-black/92"
                  />

                  <div className="relative flex items-center justify-between gap-2 p-[22px]">
                    <span className="rounded-[3px] border border-white/15 bg-black/70 px-2.5 py-1 font-sans text-[11px] font-semibold tracking-[0.4px] text-text-primary uppercase backdrop-blur-[4px]">
                      {formatOrderedCoachTag(coach.indexTag, idx)}
                    </span>
                  {coach.reviewCount >= 3 && coach.avgRating !== null ? (
                    <span className="rounded-[3px] border border-brand-orange/40 bg-black/75 px-2.5 py-1 font-sans text-[12px] font-semibold text-brand-orange backdrop-blur-[4px]">
                      ★ {coach.avgRating.toFixed(1)} ({coach.reviewCount})
                    </span>
                  ) : null}
                </div>

                <div className="relative flex flex-col gap-[8px] p-[24px]">
                  <span className="h-[3px] w-[36px] bg-brand-orange" />
                  <h3 className="font-display text-[24px] font-bold uppercase text-text-primary">
                    {coach.fullName}
                  </h3>
                  <p className="font-sans text-[13px] font-medium text-text-secondary">
                    {coach.yearsExperience} năm kinh nghiệm · {coach.certifications}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6. WHY CHOOSE SECTION (Figma 3:123) */}
      <section className="border-b border-border-divider bg-[#0b0b0b] px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[32px]">
          <div className="flex flex-col gap-[6px]">
            <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
              Chuẩn mực vận hành tại Kinetra
            </p>
            <h2 className="font-display text-[32px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[40px]">
              MINH BẠCH CHÍNH SÁCH · <span className="text-brand-orange">TỐI ƯU TRẢI NGHIỆM</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-[20px] sm:grid-cols-2 lg:grid-cols-4">
            {WHY_CHOOSE_ITEMS.map((item) => (
              <div
                key={item.code}
                className="flex flex-col gap-[12px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px]"
              >
                <span className="font-sans text-[11px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                  QUY TẮC · {item.code}
                </span>
                <h3 className="font-display text-[19px] font-bold leading-[1.3] text-text-primary">
                  {item.title}
                </h3>
                <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. HOW IT WORKS 5-STEP SECTION (Figma 3:146) */}
      <section className="border-b border-border-divider px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[36px]">
          <div className="mx-auto flex max-w-[760px] flex-col items-center gap-[6px] text-center">
            <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
              Quy trình 5 bước
            </p>
            <h2 className="font-display text-[32px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[40px]">
              BẮT ĐẦU THẬT ĐƠN GIẢN ·{' '}
              <span className="text-brand-orange">DUY TRÌ PHONG ĐỘ DỄ DÀNG HƠN</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-[20px] md:grid-cols-2 lg:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <div
                key={step.num}
                className="flex flex-col gap-[14px] rounded-[4px] border border-border-divider bg-[#0e0e0e] p-[26px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[38px] font-bold leading-none text-brand-orange">
                    {step.num}
                  </span>
                  <span className="rounded-[3px] border border-border-strong bg-bg-elevated px-2.5 py-1 font-sans text-[11px] font-semibold tracking-[0.36px] text-text-secondary uppercase">
                    {step.tag}
                  </span>
                </div>
                <span className="h-[3px] w-[36px] bg-brand-orange" />
                <h3 className="font-display text-[20px] font-bold text-text-primary">
                  {step.title}
                </h3>
                <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                  {step.desc}
                </p>
              </div>
            ))}

            {/* Card 06: QuickStart CTA (Figma 16:110) */}
            <div className="flex flex-col justify-between gap-[16px] rounded-[4px] border border-brand-orange bg-[rgba(255,122,0,0.08)] p-[26px]">
              <div className="flex flex-col gap-[10px]">
                <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                  BẮT ĐẦU NGAY HÔM NAY
                </span>
                <h3 className="font-display text-[24px] font-bold leading-[1.25] text-text-primary uppercase">
                  SẴN SÀNG CHO BUỔI TẬP ĐẦU TIÊN?
                </h3>
                <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                  Đăng ký tài khoản miễn phí bằng Email để xem lịch chi tiết và giữ chỗ lớp mở ngay
                  hôm nay.
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  onNavigate(isAuthenticated ? ROUTES.PUBLIC.CLASSES : ROUTES.AUTH.REGISTER)
                }
              >
                {isAuthenticated ? 'CHỌN LỚP NGAY' : 'TẠO TÀI KHOẢN NGAY'}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 8. CONSULTATION FORM SECTION (Figma 16:117) */}
      <section className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Photo Panel (Figma 16:118) */}
        <div className="relative min-h-[340px] overflow-hidden lg:col-span-5 lg:min-h-[620px]">
          <img
            src={classBannerBoxing}
            alt="Không gian tập luyện tại Kinetra"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/30"
          />
          <div className="relative flex h-full flex-col justify-end gap-2.5 p-8 lg:p-[48px]">
            <span className="h-[3px] w-[44px] bg-brand-orange" />
            <h2 className="font-display text-[28px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[34px]">
              TƯ VẤN LỘ TRÌNH &amp; LỊCH HỌC
            </h2>
            <p className="max-w-[460px] font-sans text-[14px] leading-[1.55] text-text-secondary">
              Đội ngũ lễ tân và HLV hỗ trợ chọn lớp đúng cấp độ &amp; khung giờ phù hợp nhất với thể
              trạng của bạn.
            </p>
          </div>
        </div>

        {/* Right Form Panel (Figma 16:125) */}
        <div className="flex items-center bg-[#0d0d0d] px-6 py-12 lg:col-span-7 lg:px-[72px] lg:py-[60px]">
          <form onSubmit={handleConsultSubmit} className="flex w-full max-w-[620px] flex-col gap-[22px]" noValidate>
            <div className="flex flex-col gap-1.5">
              <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                Nhận tư vấn trực tiếp tại trung tâm
              </span>
              <h3 className="font-display text-[30px] font-bold uppercase text-text-primary sm:text-[36px]">
                ĐĂNG KÝ NHẬN TƯ VẤN
              </h3>
              <p className="font-sans text-[12px] text-text-muted">
                <span className="text-brand-orange">*</span> Thông tin bắt buộc
              </p>
            </div>

            {consultError ? (
              <p className="rounded-[4px] border border-status-danger/40 bg-status-danger/10 px-4 py-2.5 font-sans text-[13px] text-status-danger">
                {consultError}
              </p>
            ) : null}

            <div className="flex flex-col gap-1.5 border-b border-border-strong pb-2 focus-within:border-brand-orange">
              <label htmlFor="consult-name" className="font-sans text-[13px] font-medium text-text-primary">
                Họ và tên <span className="text-brand-orange">*</span>
              </label>
              <input
                id="consult-name"
                name="fullName"
                type="text"
                value={consultName}
                onChange={(e) => setConsultName(e.target.value)}
                placeholder="Nhập họ và tên của bạn"
                className="bg-transparent py-1 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 border-b border-border-strong pb-2 focus-within:border-brand-orange">
              <label htmlFor="consult-email" className="font-sans text-[13px] font-medium text-text-primary">
                Email liên hệ <span className="text-brand-orange">*</span>
              </label>
              <input
                id="consult-email"
                name="email"
                type="email"
                value={consultEmail}
                onChange={(e) => setConsultEmail(e.target.value)}
                placeholder="Ví dụ: hocvien@example.com (nhận lịch học & tư vấn)"
                className="bg-transparent py-1 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 border-b border-border-strong pb-2 focus-within:border-brand-orange">
              <label htmlFor="consult-phone" className="font-sans text-[13px] font-medium text-text-primary">
                Số điện thoại (tùy chọn)
              </label>
              <input
                id="consult-phone"
                name="phone"
                type="tel"
                value={consultPhone}
                onChange={(e) => setConsultPhone(e.target.value)}
                placeholder="Ví dụ: 0912345678"
                className="bg-transparent py-1 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5 border-b border-border-strong pb-2 focus-within:border-brand-orange">
              <label htmlFor="consult-interest" className="font-sans text-[13px] font-medium text-text-primary">
                Nhu cầu / Bộ môn quan tâm
              </label>
              <select
                id="consult-interest"
                name="interest"
                value={consultInterest}
                onChange={(e) => setConsultInterest(e.target.value)}
                className="bg-[#0d0d0d] py-1 font-sans text-[14px] text-text-primary focus:outline-none"
              >
                <option value="Lớp Boxing Nền Tảng / Đối kháng">
                  Lớp Boxing Nền Tảng / Đối kháng
                </option>
                <option value="Lớp Yoga Flow & Mat Pilates">Lớp Yoga Flow &amp; Mat Pilates</option>
                <option value="Lớp Bơi lội 25m & HIIT">Lớp Bơi lội 25m &amp; HIIT</option>
                <option value="Gói thành viên tự tập 30 / 90 / 180 ngày">
                  Gói thành viên tự tập 30 / 90 / 180 ngày
                </option>
              </select>
            </div>

            <label className="flex cursor-pointer items-start gap-3 font-sans text-[13px] leading-[1.5] text-text-secondary">
              <input
                type="checkbox"
                name="consent"
                checked={consultConsent}
                onChange={(e) => setConsultConsent(e.target.checked)}
                className="mt-1 h-4 w-4 accent-brand-orange"
              />
              <span>
                Tôi đồng ý để Kinetra liên hệ tư vấn lịch lớp và gói thành viên qua thông tin đã
                cung cấp.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-5 pt-1">
              <Button type="submit" variant="primary">
                GỬI YÊU CẦU TƯ VẤN
              </Button>
              <span className="font-sans text-[13px] text-text-muted">
                Hoặc gọi trực tiếp <strong className="text-text-primary">1900 6868</strong> (05:30 –
                22:00)
              </span>
            </div>
          </form>
        </div>
      </section>
    </PublicLayout>
  )
}
