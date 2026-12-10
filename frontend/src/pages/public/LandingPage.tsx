import { useEffect, useRef, useState } from 'react'
import { Calendar, Clock, MapPin, UserRound } from 'lucide-react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import heroVisual from '@/assets/images/landing-hero.jpg'
import journeyLobbyPhoto from '@/assets/images/landing-journey-01-lobby.jpg'
import journeySwimPhoto from '@/assets/images/landing-journey-02-swim.jpg'
import journeyCourtsPhoto from '@/assets/images/landing-journey-03-courts.jpg'
import journeyCoachingPhoto from '@/assets/images/landing-journey-04-coaching.jpg'
import { MembershipPlanCards } from '@/components/domain/MembershipPlanCards'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { Marquee } from '@/components/ui/motion/Marquee'
import {
  ScrollProgressBar,
  StickyChapterShowcase,
  type ScrollChapterItem,
} from '@/components/ui/motion/ScrollCraft'
import { SpotlightCard } from '@/components/ui/motion/SpotlightCard'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import {
  getPublicCoachesApi,
  getPublicLandingApi,
  type PublicCoachCardItem,
  type PublicLandingDto,
} from '@/features/catalog/api/publicApi'
import {
  getCoachDisplayOrder,
  resolveCoachAvatar,
} from '@/features/catalog/utils/coachAvatar'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatDateVn } from '@/utils/date'

export interface LandingPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

function normalizeCoachName(raw: string): string {
  return raw.replace(/^(coach|hlv)\s+/i, '').trim()
}

function splitScheduleRule(label: string): { days: string; time: string | null } {
  const parts = label.split('·').map((part) => part.trim()).filter(Boolean)
  if (parts.length >= 2) {
    return { days: parts[0], time: parts.slice(1).join(' · ') }
  }
  return { days: label, time: null }
}

const SPORTS_STRIP = [
  { label: 'BƠI LỘI 25M', filter: 'Bơi lội' },
  { label: 'YOGA', filter: 'Yoga' },
  { label: 'GYM & SỨC MẠNH', filter: 'Gym & Thể hình' },
  { label: 'CẦU LÔNG', filter: 'Cầu lông' },
  { label: 'BÓNG RỔ', filter: 'Bóng rổ' },
  { label: 'TENNIS', filter: 'Tennis' },
  { label: 'BÓNG CHUYỀN', filter: 'Bóng chuyền' },
  { label: 'BÓNG BÀN', filter: 'Bóng bàn' },
] as const

const JOURNEY_CHAPTERS: readonly ScrollChapterItem[] = [
  {
    id: 'register',
    num: '01',
    label: 'Tài khoản',
    title: 'Đăng ký qua Email và mã OTP',
    description:
      'Nhập email, xác thực mã 6 số rồi điền mục tiêu tập luyện. Mất khoảng 30 giây để mở tài khoản và xem lịch tập.',
    imageSrc: journeyLobbyPhoto,
    imageAlt: 'Khu vực sảnh lễ tân và check-in tại Kinetra Sports Center',
    metric: '30 giây',
  },
  {
    id: 'choose',
    num: '02',
    label: 'Chọn hình thức',
    title: 'Gói tự tập và lớp học tách biệt hoàn toàn',
    description:
      'Bạn có thể đăng ký lớp trọn khóa mà không cần mua gói thành viên, hoặc chỉ mua gói tự tập 30, 90 hay 180 ngày. Hệ thống tự kiểm tra trùng lịch và sĩ số phòng.',
    imageSrc: journeySwimPhoto,
    imageAlt: 'Hồ bơi trong nhà 25m bốn làn tại Kinetra Sports Center',
    metric: 'Không ép gói',
  },
  {
    id: 'payment',
    num: '03',
    label: 'Thanh toán',
    title: 'Quét VietQR, nhận biên nhận ngay',
    description:
      'Đơn được giữ chỗ 15 phút để bạn chuyển khoản. Giao dịch được xác nhận tự động qua webhook và xuất biên nhận PDF khổ A5 ngay sau đó.',
    imageSrc: journeyCourtsPhoto,
    imageAlt: 'Sân cầu lông và bóng rổ trong nhà tại Kinetra Sports Center',
    metric: '15 phút giữ chỗ',
  },
  {
    id: 'progress',
    num: '04',
    label: 'Tập luyện',
    title: 'Theo dõi buổi học và tiến độ cùng HLV',
    description:
      'Lịch lớp tự động bỏ qua ngày nghỉ lễ và gửi nhắc trước 2 tiếng. Điểm danh, chỉ số cơ thể và nhận xét sau mỗi buổi đều lưu trong tài khoản của bạn.',
    imageSrc: journeyCoachingPhoto,
    imageAlt: 'Huấn luyện viên trao đổi tiến độ tập luyện cùng học viên tại Kinetra',
    metric: 'Nhắc trước 2h',
  },
] as const

/**
 * Screen: P01 · Landing Page — Hyperfit Aesthetic | UC19 | Figma: 02 · Landing Page (3:5)
 */
export function LandingPage({ onNavigate }: LandingPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { openClasses, plans } = useMemberPortal()

  const isStaff =
    Boolean(session) && session?.user.role !== USER_ROLE.Member

  const [featuredSports, setFeaturedSports] = useState<PublicLandingDto['featuredSports']>([])
  const [openClassCount, setOpenClassCount] = useState<number | null>(null)
  const [featuredCoaches, setFeaturedCoaches] = useState<PublicCoachCardItem[]>([])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        getPublicLandingApi(controller.signal),
        getPublicCoachesApi({ page: 1, pageSize: 3 }, controller.signal),
      ]).then(([landingRes, coachesRes]) => {
        if (landingRes.status === 'fulfilled') {
          if (landingRes.value.featuredSports.length > 0) {
            setFeaturedSports(landingRes.value.featuredSports)
          }
          setOpenClassCount(landingRes.value.openClassCount)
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
  const totalOpenClasses = openClassCount ?? openClasses.length
  const sportsStripItems =
    featuredSports.length > 0
      ? featuredSports.map((s) => ({ label: s.name.toUpperCase(), filter: s.name }))
      : SPORTS_STRIP.map((s) => ({ label: s.label, filter: s.filter }))

  const heroRef = useRef<HTMLElement | null>(null)
  const prefersReduced = useReducedMotion()
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })
  const heroBgY = useTransform(heroScroll, [0, 1], ['0%', '16%'])
  const heroBgScale = useTransform(heroScroll, [0, 1], [1.02, 1.1])
  const heroFgY = useTransform(heroScroll, [0, 1], ['0px', '-28px'])

  return (
    <PublicLayout activeNav="home" onNavigate={onNavigate}>
      <ScrollProgressBar />

      {/* 1. HERO SECTION (Figma 3:9) */}
      <section
        ref={heroRef}
        className="relative min-h-[640px] w-full overflow-hidden border-b border-border-divider lg:min-h-[680px]"
      >
        <motion.img
          src={heroVisual}
          alt="Không gian tập luyện tại Kinetra Sports Center"
          style={prefersReduced ? undefined : { y: heroBgY, scale: heroBgScale }}
          className="absolute inset-0 h-full w-full object-cover object-center will-change-transform"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(8,8,8,0.92) 0%, rgba(8,8,8,0.72) 48%, rgba(8,8,8,0.34) 100%), linear-gradient(180deg, rgba(8,8,8,0.65) 0%, rgba(8,8,8,0.1) 30%, rgba(8,8,8,0.95) 100%)',
          }}
        />

        <motion.div
          style={prefersReduced ? undefined : { y: heroFgY }}
          className="relative mx-auto flex min-h-[640px] max-w-[1280px] flex-col justify-between px-6 py-14 will-change-transform lg:min-h-[680px] lg:px-[80px] lg:py-[72px]"
        >
          {/* HeroCopy (Figma 3:34) */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 flex max-w-[780px] flex-col items-start gap-[18px] lg:mt-12"
          >
            <h1 className="flex flex-col font-display text-[36px] leading-[1.15] uppercase sm:text-[48px] lg:text-[56px]">
              <span className="font-bold text-text-primary sm:whitespace-nowrap">
                TẬP LUYỆN ĐA MÔN
              </span>
              <span className="font-bold italic text-brand-orange sm:whitespace-nowrap">
                TỰ TẬP HOẶC THEO LỚP
              </span>
            </h1>

            <p className="max-w-[500px] font-sans text-[15px] leading-[1.6] text-text-secondary sm:text-[16px]">
              Mua gói tự tập 30, 90, 180 ngày hoặc đăng ký lớp trọn khóa cùng HLV. Hai hình thức
              tách biệt, không ràng buộc nhau.
            </p>

            <div className="flex flex-wrap items-center gap-[14px] pt-2">
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
              >
                XEM LỚP ĐANG MỞ
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.PUBLIC.PLANS)}
              >
                XEM GÓI THÀNH VIÊN
              </Button>
            </div>
          </motion.div>

          {/* Bottom Bar: Callouts (3:46) */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-12 flex flex-col justify-end gap-6 pt-8 md:flex-row md:items-end"
          >
            <div className="flex flex-wrap items-center gap-[28px]">
              <div className="flex items-center gap-[12px]">
                <span className="h-[34px] w-[3px] rounded-[2px] bg-brand-orange" />
                <div>
                  <p className="font-sans text-[11px] font-semibold tracking-[0.42px] text-text-muted uppercase">
                    LỚP HỌC ĐỘC LẬP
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
                    XÁC NHẬN TỰ ĐỘNG 24/7
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </section>

      {/* 2. SPORTS MARQUEE STRIP (Figma 3:59) */}
      <section
        aria-label="Các bộ môn tại Kinetra"
        className="border-b border-border-divider bg-[#0c0c0c] py-4"
      >
        <Marquee durationSeconds={26} gapRem={2.5}>
          {sportsStripItems.map((sport) => (
            <button
              key={sport.label}
              type="button"
              onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES, { sport: sport.filter })}
              className="inline-flex cursor-pointer items-center gap-6 font-display text-[17px] font-bold tracking-[0.6px] text-text-secondary uppercase transition-colors hover:text-brand-orange sm:text-[19px]"
            >
              <span>{sport.label}</span>
              <span aria-hidden="true" className="text-brand-orange/60">
                /
              </span>
            </button>
          ))}
        </Marquee>
      </section>

      {/* 3. FEATURED OPEN CLASSES (UC19, Figma 3:67) */}
      <section className="border-b border-border-divider px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[36px]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <h2 className="font-display text-[30px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[38px]">
              <span className="text-brand-orange">LỚP ĐANG MỞ</span> ĐĂNG KÝ
            </h2>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
            >
              <span>XEM TẤT CẢ {totalOpenClasses} LỚP MỞ</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-[24px] lg:grid-cols-3">
            {featuredClasses.map((cls, idx) => {
              const seatsLeft = Math.max(0, cls.capacity - cls.enrolledCount)
              const isFull = seatsLeft <= 0
              const isAlmostFull = !isFull && seatsLeft / cls.capacity <= 0.25
              const schedule = splitScheduleRule(cls.scheduleRuleLabel)
              const coachDisplayName = normalizeCoachName(cls.coachName)

              return (
                <motion.div
                  key={cls.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.36, delay: idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
                  className="h-full"
                >
                  <SpotlightCard className="h-full rounded-[4px] border border-border-strong bg-[#0d0d0d] transition-all duration-200 hover:-translate-y-1 hover:border-brand-orange/60">
                    <article className="flex h-full flex-col justify-between gap-5 p-6">
                      <div className="flex flex-col gap-4">
                        {/* Tier 1: Sport/Level + Slot capacity */}
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-sans text-[11px] font-semibold tracking-[0.6px] text-brand-orange uppercase">
                            {cls.sportName}
                            <span className="mx-1.5 text-border-strong">·</span>
                            <span className="text-text-muted">{cls.level}</span>
                          </span>
                          <span
                            className={`shrink-0 font-sans text-[12px] font-medium tabular-nums ${
                              isFull
                                ? 'text-status-danger'
                                : isAlmostFull
                                  ? 'text-brand-orange'
                                  : 'text-text-secondary'
                            }`}
                          >
                            {isFull
                              ? `Hết chỗ (${cls.enrolledCount}/${cls.capacity})`
                              : `Còn ${seatsLeft}/${cls.capacity} chỗ`}
                          </span>
                        </div>

                        {/* Tier 2: Class Name */}
                        <h3 className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                          {cls.name}
                        </h3>

                        {/* Tier 3: Dedicated Schedule Block */}
                        <div className="flex flex-col gap-1.5 rounded-[3px] border border-border-divider bg-[#121212] px-3.5 py-2.5">
                          <div className="flex items-center gap-2 text-[13px] font-medium text-text-primary">
                            <Calendar
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-brand-orange"
                            />
                            <span>{schedule.days}</span>
                          </div>
                          {schedule.time && (
                            <div className="flex items-center gap-2 text-[12px] font-medium tabular-nums text-text-secondary">
                              <Clock
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0 text-text-muted"
                              />
                              <span>{schedule.time}</span>
                            </div>
                          )}
                        </div>

                        {/* Tier 4: Instructor & Venue / Start Date */}
                        <div className="flex flex-col gap-1.5 font-sans text-[13px]">
                          <div className="flex items-center gap-2 text-text-secondary">
                            <UserRound
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-text-muted"
                            />
                            <span>
                              <span className="text-text-muted">HLV:</span>{' '}
                              <span className="font-medium text-text-primary">
                                {coachDisplayName}
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-text-muted">
                            <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {cls.roomName} · KG {formatDateVn(cls.startDateIso)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Tier 5: Price & Action */}
                      <div className="flex flex-col gap-4 pt-1">
                        <div className="h-px w-full bg-border-divider" />
                        <div className="flex items-end justify-between gap-3">
                          <div className="flex flex-col">
                            <span className="font-sans text-[11px] font-medium tracking-[0.4px] text-text-muted uppercase">
                              Học phí{cls.totalSessions > 0 ? ` · ${cls.totalSessions} buổi` : ''}
                            </span>
                            <span className="font-display text-[24px] font-bold leading-tight tabular-nums text-text-primary">
                              {cls.priceVnd === 0 ? '0 ₫' : <AnimatedVnd value={cls.priceVnd} />}
                            </span>
                          </div>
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
                  </SpotlightCard>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 4. MEMBERSHIP PLANS SECTION (Figma 3:364) */}
      <section className="border-b border-border-divider bg-[#0a0a0a] px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[32px]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <h2 className="font-display text-[30px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[38px]">
              <span className="text-brand-orange">GÓI HỘI VIÊN</span> TỰ TẬP
            </h2>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.PLANS)}
            >
              XEM BẢNG GIÁ
            </Button>
          </div>

          <MembershipPlanCards
            plans={plans}
            isStaff={isStaff}
            notchBgClass="bg-[#0a0a0a]"
            showPolicyNote
            onSelectPlan={(plan) =>
              isAuthenticated
                ? onNavigate(ROUTES.MEMBER.MEMBERSHIP_CHECKOUT, { planId: plan.id })
                : onNavigate(
                    `${ROUTES.AUTH.LOGIN}?returnTo=${encodeURIComponent(`${ROUTES.MEMBER.MEMBERSHIP_CHECKOUT}?planId=${plan.id}`)}`,
                  )
            }
          />
        </div>
      </section>

      {/* 5. COACHES SHOWCASE SECTION (Figma 3:97) */}
      <section className="border-b border-border-divider px-6 py-[72px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[32px]">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <h2 className="font-display text-[30px] font-bold leading-[1.2] text-text-primary uppercase sm:text-[38px]">
              <span className="text-brand-orange">HUẤN LUYỆN VIÊN</span> TẠI KINETRA
            </h2>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.COACHES)}
            >
              XEM TẤT CẢ HLV
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-[24px] md:grid-cols-3">
            {[...featuredCoaches]
              .sort((a, b) => getCoachDisplayOrder(a) - getCoachDisplayOrder(b))
              .map((coach, idx) => (
                <motion.article
                  key={coach.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.38, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: coach.id })}
                  className="group relative flex h-[430px] cursor-pointer flex-col justify-between overflow-hidden rounded-[4px] border border-border-strong bg-[#111] transition-colors duration-200 hover:border-brand-orange/60"
                >
                  <img
                    src={resolveCoachAvatar(coach)}
                    alt={coach.fullName}
                    className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/20 to-black/92"
                  />

                  <div className="relative flex items-center justify-between gap-2 p-[22px]">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-[3px] bg-brand-orange font-display text-[14px] font-bold tabular-nums text-text-inverse">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {coach.reviewCount >= 3 && coach.avgRating !== null ? (
                      <span className="rounded-[3px] border border-brand-orange/40 bg-black/75 px-2.5 py-1 font-sans text-[12px] font-semibold tabular-nums text-brand-orange backdrop-blur-[4px]">
                        ★ {coach.avgRating.toFixed(1)} ({coach.reviewCount})
                      </span>
                    ) : null}
                  </div>

                  <div className="relative flex flex-col gap-[8px] p-[24px]">
                    <span className="h-[3px] w-[32px] bg-brand-orange transition-all duration-300 group-hover:w-[56px]" />
                    <h3 className="font-display text-[24px] font-bold italic uppercase text-text-primary">
                      {coach.fullName}
                    </h3>
                    <p className="font-sans text-[13px] font-medium text-text-secondary">
                      {coach.yearsExperience} năm kinh nghiệm · {coach.certifications}
                    </p>
                  </div>
                </motion.article>
              ))}
          </div>
        </div>
      </section>

      {/* 6. SCROLLYTELLING: HOW KINETRA WORKS */}
      <StickyChapterShowcase
        heading="CÁCH BẮT ĐẦU TẠI KINETRA"
        chapters={JOURNEY_CHAPTERS}
        footerAction={
          <Button
            type="button"
            variant="primary"
            onClick={() =>
              onNavigate(isAuthenticated ? ROUTES.PUBLIC.CLASSES : ROUTES.AUTH.REGISTER)
            }
          >
            {isAuthenticated ? 'CHỌN LỚP NGAY' : 'TẠO TÀI KHOẢN NGAY'}
          </Button>
        }
      />
    </PublicLayout>
  )
}
