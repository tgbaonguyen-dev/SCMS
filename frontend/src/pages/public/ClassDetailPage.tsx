import { useEffect, useState } from 'react'
import { Calendar, ChevronDown, Clock, Dumbbell, MapPin, Star, Users } from 'lucide-react'
import { motion } from 'motion/react'
import boltIcon from '@/assets/icons/kinetra-bolt.svg'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { BorderBeam } from '@/components/ui/motion/BorderBeam'
import { Marquee } from '@/components/ui/motion/Marquee'
import { SpotlightCard } from '@/components/ui/motion/SpotlightCard'
import { env } from '@/config/env'
import { httpRequest } from '@/lib/http/httpClient'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { resolveCoachAvatar } from '@/features/catalog/utils/coachAvatar'
import { resolveSportBanner } from '@/features/catalog/utils/sportBanner'
import {
  getPublicClassDetailApi,
  mapPublicClassDtoToUi,
} from '@/features/scheduling/api/schedulingApi'
import type { OpenClassItem } from '@/features/scheduling/types/scheduling.types'
import { cancelRefundPolicyLines, cancelRefundSummary } from '@/features/policy/centerPolicy'
import { useRefundCutoffHours } from '@/features/policy/hooks/useRefundCutoffHours'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { isAbortError, toLoadFailure, type LoadFailure } from '@/utils/loadError'

export interface ClassDetailPageProps {
  classId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function normalizeCoachName(raw: string): string {
  return raw.replace(/^(coach|hlv)\s+/i, '').trim()
}

function expandSyllabusModules(
  syllabus: ReadonlyArray<{ label: string; content: string }>,
): Array<{ label: string; content: string }> {
  if (syllabus.length !== 1) return [...syllabus]
  const only = syllabus[0]
  const parts = only.content
    .split(/;\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean)
  if (parts.length < 2) return [...syllabus]

  return parts.map((segment, index) => {
    const colonIdx = segment.indexOf(':')
    if (colonIdx > 0 && colonIdx < 28) {
      return {
        label: segment.slice(0, colonIdx).trim(),
        content: segment.slice(colonIdx + 1).trim(),
      }
    }
    return {
      label: `Giai đoạn ${index + 1}`,
      content: segment,
    }
  })
}

/**
 * Screen: P03 · Chi tiết lớp & Đăng ký (Normal 29:158 + Full 80:4) | UC09, UC27
 */
export function ClassDetailPage({ classId, onNavigate, onLoggedOut }: ClassDetailPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { openClasses, enrollments, bookClass } = useMemberPortal()
  const { showToast } = useToast()
  // Only a signed-in Manager can read the live refund cutoff; for everyone else it stays undefined (neutral wording).
  const refundCutoffHours = useRefundCutoffHours()

  const isMember = isAuthenticated && session?.user.role === USER_ROLE.Member
  const isStaff = isAuthenticated && session?.user.role !== USER_ROLE.Member

  const [bookingError, setBookingError] = useState<{
    message: string
    existingOrderId?: string
  } | null>(null)
  // The result of the read is tagged with the class it was asked for, so a late answer or a route change can never
  // show another class. "Not found" (HTTP 404) and "could not load" (network, HTTP 5xx) are different states.
  const [detailRead, setDetailRead] = useState<
    | { classId: string; status: 'ready'; cls: OpenClassItem }
    | { classId: string; status: 'error'; failure: LoadFailure }
    | { classId: string; status: 'loading' }
    | null
  >(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [confirmEnrollOpen, setConfirmEnrollOpen] = useState(false)
  const [isBooking, setIsBooking] = useState(false)
  const [showAllSessions, setShowAllSessions] = useState(false)
  const [preCheck, setPreCheck] = useState<{ classId: string; reasons: string[] } | null>(null)

  // The class comes from the route only; no other class is ever opened in its place.
  const targetClassId = classId

  useEffect(() => {
    if (env.useMockApi || !targetClassId) return
    const controller = new AbortController()
    const requested = targetClassId
    const timer = window.setTimeout(() => {
      setDetailRead({ classId: requested, status: 'loading' })
      void getPublicClassDetailApi(requested, controller.signal)
        .then((dto) => {
          if (controller.signal.aborted) return
          setDetailRead({ classId: requested, status: 'ready', cls: mapPublicClassDtoToUi(dto) })
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || isAbortError(error)) return
          setDetailRead({ classId: requested, status: 'error', failure: toLoadFailure(error) })
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [targetClassId, reloadKey])

  // Pre-check booking eligibility (BR-2 overlap, BR-9 same sport, <16 emergency contact) before payment.
  useEffect(() => {
    if (env.useMockApi || !isMember || !targetClassId) return
    const controller = new AbortController()
    void httpRequest<{ canEnroll: boolean; reasons: string[] }>(
      `/api/classes/${encodeURIComponent(targetClassId)}/booking-check`,
      { method: 'GET', auth: true, signal: controller.signal },
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setPreCheck({ classId: targetClassId, reasons: res.canEnroll ? [] : res.reasons ?? [] })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setPreCheck(null)
      })
    return () => controller.abort()
  }, [isMember, targetClassId])

  const preCheckReasons =
    isMember && targetClassId && preCheck?.classId === targetClassId ? preCheck.reasons : []

  const currentRead = detailRead && detailRead.classId === targetClassId ? detailRead : null
  const cls: OpenClassItem | null = !targetClassId
    ? null
    : env.useMockApi
      ? (openClasses.find((item) => item.id === targetClassId) ?? null)
      : currentRead?.status === 'ready'
        ? currentRead.cls
        : null

  if (!cls) {
    const failure = !env.useMockApi && currentRead?.status === 'error' ? currentRead.failure : null
    const isNotFound = !targetClassId || env.useMockApi || failure?.kind === 'not-found'
    const backToCatalog = () => onNavigate(ROUTES.PUBLIC.CLASSES)
    const emptyState =
      failure && failure.kind !== 'not-found' ? (
        <LoadErrorState
          title="Không thể tải thông tin lớp học"
          message={failure.message}
          onRetry={() => setReloadKey((key) => key + 1)}
          secondaryActionLabel="QUAY LẠI DANH SÁCH LỚP"
          onSecondaryAction={backToCatalog}
        />
      ) : isNotFound ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-4 rounded-[4px] border border-border-subtle bg-bg-elevated p-10 text-center"
        >
          <p className="font-display text-[18px] font-bold uppercase text-text-primary">
            Không tìm thấy lớp học
          </p>
          <p className="font-sans text-[15px] text-text-secondary">
            Lớp học này không tồn tại hoặc không còn mở đăng ký.
          </p>
          <Button type="button" variant="secondary" onClick={backToCatalog}>
            QUAY LẠI DANH SÁCH LỚP
          </Button>
        </div>
      ) : (
        <DetailPanelSkeleton sections={3} label="Đang tải thông tin chi tiết lớp học..." />
      )
    if (isMember) {
      return (
        <MemberPortalLayout
          activeNav="classes"
          title="CHI TIẾT LỚP HỌC"
          subtitle="Đề cương khóa học, lịch buổi dự kiến và đăng ký giữ chỗ trực tuyến."
          onNavigate={onNavigate}
          onLoggedOut={onLoggedOut}
        >
          {emptyState}
        </MemberPortalLayout>
      )
    }
    return (
      <PublicLayout activeNav="classes" onNavigate={onNavigate}>
        <div className="mx-auto max-w-[1280px] px-[24px] py-[44px] lg:px-[80px]">{emptyState}</div>
      </PublicLayout>
    )
  }

  const remaining = Math.max(0, cls.capacity - cls.enrolledCount)
  const badge = (cls.seatBadge ?? '').toUpperCase()
  const isFull = badge === 'FULL' || remaining <= 0
  const isAlmostFull =
    !isFull &&
    (badge === 'ALMOST_FULL' || (!badge && cls.capacity > 0 && remaining / cls.capacity <= 0.2))
  const isAlreadyEnrolled = enrollments.some(
    (item) => item.classId === cls.id && item.status === 'Enrolled',
  )

  const sessionCountLabel = cls.totalSessions > 0 ? `${cls.totalSessions} BUỔI` : 'THEO LỊCH KHÓA'
  const bannerImage = resolveSportBanner(`${cls.sportName} ${cls.name}`)
  const coachAvatar = resolveCoachAvatar({
    fullName: cls.coachName,
    indexTag: cls.sportName,
    sports: [cls.sportName],
  })
  const showCoachRating = cls.coachReviewCount >= 3 && cls.coachRating !== null

  const alternativeClasses = openClasses
    .filter((item) => item.id !== cls.id && item.enrolledCount < item.capacity)
    .sort((a, b) => {
      const aSameSport = a.sportName === cls.sportName ? 0 : 1
      const bSameSport = b.sportName === cls.sportName ? 0 : 1
      return aSameSport - bSameSport
    })
    .slice(0, 3)

  const handleRequestEnroll = () => {
    setBookingError(null)
    if (!isAuthenticated) {
      showToast({
        variant: 'info',
        title: 'Vui lòng đăng nhập để đăng ký lớp',
        description: 'Bạn cần có tài khoản Học viên Kinetra để giữ chỗ học.',
      })
      onNavigate(ROUTES.AUTH.LOGIN, {
        returnTo: `/classes/${encodeURIComponent(cls.id)}`,
      })
      return
    }
    setConfirmEnrollOpen(true)
  }

  const handleConfirmBookClass = async () => {
    if (isBooking) return
    setIsBooking(true)
    setBookingError(null)
    try {
      const result = await bookClass(cls.id)
      setConfirmEnrollOpen(false)
      if (!result.ok) {
        setBookingError({
          message: result.error ?? 'Không thể đăng ký lớp học này.',
          existingOrderId: result.existingOrderId,
        })
        return
      }

      if (result.data?.freeEnrolled) {
        showToast({
          variant: 'success',
          title: `Đăng ký thành công ${cls.name}`,
          description: 'Lớp miễn phí đã được ghi danh ngay lập tức vào lịch học của bạn.',
        })
        onNavigate(ROUTES.MEMBER.SCHEDULE)
        return
      }

      if (result.data?.order) {
        showToast({
          variant: 'info',
          title: `Đã tạo đơn ${result.data.order.orderCode}`,
          description: 'Hoàn tất thanh toán VietQR trước thời điểm hết hạn hiển thị trên đơn để giữ chỗ chính thức.',
        })
        onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: result.data.order.id })
      }
    } finally {
      setIsBooking(false)
    }
  }

  const coachDisplayName = normalizeCoachName(cls.coachName)
  const syllabusModules = expandSyllabusModules(cls.syllabus)
  const visibleSessions = showAllSessions ? cls.previewSessions : cls.previewSessions.slice(0, 6)

  const body = isFull ? (
    /* FULL CAPACITY STATE — Figma 80:4 (P03 · Chi tiết lớp — Đã đầy chỗ) */
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className={isMember ? 'flex flex-col gap-[24px]' : 'mx-auto flex max-w-[1280px] flex-col gap-[24px] px-[24px] py-[44px] lg:px-[80px]'}
    >
      <div className="grid grid-cols-1 items-start gap-[28px] xl:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-[20px]">
          <div className="flex flex-wrap items-center gap-3 font-sans text-[12px] font-semibold uppercase tracking-[0.6px]">
            <span className="text-brand-orange">
              {cls.sportName} · {cls.level}
            </span>
            <span className="text-status-danger">
              Đã đầy chỗ ({cls.enrolledCount}/{cls.capacity} HV)
            </span>
          </div>

          <h2 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[36px]">
            {cls.name}
          </h2>

          <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
            Khai giảng {formatDateVn(cls.startDateIso)} · {cls.scheduleRuleLabel} · {cls.roomName} ·
            HLV {coachDisplayName}.
          </p>

          <div className="flex flex-col gap-[6px] rounded-[4px] border border-[#2a2725] bg-[rgba(240,71,71,0.1)] p-[18px]">
            <p className="font-sans text-[14px] font-semibold text-status-danger">
              Lớp học này đã đủ sĩ số tối đa ({cls.enrolledCount} / {cls.capacity} học viên)
            </p>
            <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
              Trung tâm không áp dụng danh sách chờ (waitlist). Bạn có thể chọn lớp cùng môn hoặc
              lớp khác đang mở đăng ký bên dưới.
            </p>
          </div>

          <SpotlightCard className="rounded-[4px] border border-white/[0.1] bg-[rgba(14,15,19,0.84)] p-[24px] backdrop-blur-[8px]">
            <div className="flex flex-col gap-[14px]">
              <h3 className="font-display text-[16px] font-bold uppercase text-text-primary">
                LỚP ĐANG MỞ ĐĂNG KÝ GỢI Ý
              </h3>

              <div className="flex flex-col gap-[12px]">
                {alternativeClasses.map((alt) => {
                  const altRem = Math.max(0, alt.capacity - alt.enrolledCount)
                  return (
                    <div
                      key={alt.id}
                      className="flex flex-col justify-between gap-3 rounded-[4px] border border-white/[0.08] bg-[rgba(10,11,14,0.8)] p-[16px] transition-colors hover:border-brand-orange/45 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 flex-col gap-[4px]">
                        <p className="font-sans text-[14px] font-semibold text-text-primary">
                          {alt.name}
                        </p>
                        <p className="font-sans text-[12px] text-text-secondary">
                          Khai giảng {formatDateVn(alt.startDateIso)} · {alt.scheduleRuleLabel} ·{' '}
                          {alt.priceVnd === 0 ? 'Miễn phí' : formatVnd(alt.priceVnd)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-[12px]">
                        <span className="whitespace-nowrap font-sans text-[12px] font-medium tabular-nums text-text-secondary">
                          Còn {altRem}/{alt.capacity} chỗ
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          className="shrink-0 whitespace-nowrap"
                          onClick={() => onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: alt.id })}
                        >
                          XEM LỚP NÀY
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </SpotlightCard>
        </div>

        {/* Right Full Summary Card (Figma 80:46) */}
        <aside className="sticky top-[96px]">
          <SpotlightCard
            spotlightColor="rgba(255, 122, 0, 0.14)"
            className="rounded-[4px] border border-white/[0.1] bg-[rgba(14,15,19,0.84)] p-[28px] backdrop-blur-[8px]"
          >
            <div className="flex flex-col gap-[16px]">
              <span className="font-sans text-[12px] font-semibold tracking-[0.5px] text-status-danger uppercase">
                Đã đầy chỗ
              </span>
              <p className="whitespace-nowrap font-display text-[32px] font-bold leading-[1.2] tabular-nums text-text-muted">
                {cls.priceVnd === 0 ? '0 ₫' : formatVnd(cls.priceVnd)}
              </p>
              <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
                Trọn khóa {sessionCountLabel.toLowerCase()} · Không yêu cầu có gói thành viên.
              </p>

              <Button type="button" variant="secondary" fullWidth disabled>
                ĐÃ ĐẦY CHỖ — KHÔNG THỂ ĐĂNG KÝ
              </Button>
              <Button
                type="button"
                variant="primary"
                fullWidth
                onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES, { sport: cls.sportName })}
              >
                XEM LỚP {cls.sportName.toUpperCase()} KHÁC
              </Button>
            </div>
          </SpotlightCard>
        </aside>
      </div>
    </motion.div>
  ) : (
    /* NORMAL AVAILABLE STATE — Athletic Editorial Course Detail (HT Fitness Institute inspired, Kinetra Orange) */
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col"
    >
      {/* 1. CINEMATIC HERO BANNER */}
      <section
        className={
          isMember
            ? 'relative min-h-[290px] w-full overflow-hidden rounded-[4px] border border-border-default bg-[#0a0a0c]'
            : 'relative min-h-[380px] w-full overflow-hidden border-b border-border-divider bg-[#0a0a0c] lg:min-h-[430px]'
        }
      >
        <img
          src={bannerImage}
          alt={cls.name}
          className="absolute inset-0 h-full w-full scale-[1.02] object-cover object-[center_22%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(95deg, rgba(8,8,10,0.92) 0%, rgba(8,8,10,0.72) 52%, rgba(8,8,10,0.36) 100%), linear-gradient(180deg, rgba(8,8,10,0.45) 0%, rgba(8,8,10,0.18) 40%, rgba(8,8,10,0.95) 100%)',
          }}
        />

        <div
          className={
            isMember
              ? 'relative flex min-h-[290px] flex-col justify-end gap-6 p-6 sm:p-8'
              : 'relative mx-auto flex min-h-[360px] max-w-[1280px] flex-col justify-end gap-8 px-6 py-10 lg:min-h-[400px] lg:px-[80px] lg:py-12'
          }
        >
          {/* Hero Headline */}
          <div className="flex max-w-[780px] flex-col gap-2">
            <h1 className="font-display text-[34px] font-bold uppercase leading-[1.12] tracking-[-0.01em] text-white sm:text-[48px] lg:text-[54px]">
              {cls.name}
            </h1>
            <p className="font-display text-[20px] font-bold italic uppercase tracking-[0.04em] text-brand-orange sm:text-[26px]">
              {cls.sportName} · {cls.level}
              {cls.totalSessions > 0 ? ` · ${cls.totalSessions} BUỔI` : ''}
            </p>
          </div>

          {/* Quick Spec Strip */}
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-white/[0.12] pt-5 font-sans text-[13px]">
            <div className="flex items-center gap-2 text-text-secondary">
              <Calendar aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <span>
                Khai giảng{' '}
                <strong className="font-semibold tabular-nums text-text-primary">
                  {formatDateVn(cls.startDateIso)}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-2 text-text-secondary">
              <Clock aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <strong className="font-semibold text-text-primary">{cls.scheduleRuleLabel}</strong>
            </div>
            <div className="flex items-center gap-2 text-text-secondary">
              <MapPin aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <span>{cls.roomName}</span>
            </div>
            <div className="flex items-center gap-2 text-text-secondary">
              <Users aria-hidden="true" className="h-4 w-4 text-brand-orange" />
              <span
                className={
                  isAlmostFull
                    ? 'font-semibold tabular-nums text-brand-orange'
                    : 'font-semibold tabular-nums text-text-primary'
                }
              >
                Còn {remaining}/{cls.capacity} chỗ
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ASYMMETRIC OVERVIEW STRIP */}
      <section
        className={
          isMember
            ? 'border-b border-border-divider py-7'
            : 'border-b border-border-divider bg-[#0c0c0e] px-6 py-9 lg:px-[80px]'
        }
      >
        <div
          className={
            isMember
              ? 'grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center'
              : 'mx-auto grid max-w-[1280px] grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center'
          }
        >
          <div className="flex flex-col gap-1 lg:col-span-4">
            <h2 className="font-display text-[24px] font-bold uppercase leading-[1.15] sm:text-[28px]">
              <span className="text-brand-orange">MỤC TIÊU</span>{' '}
              <span className="text-text-primary">KHÓA HỌC</span>
            </h2>
            {cls.totalSessions > 0 && (
              <p className="font-sans text-[12.5px] font-medium text-text-muted tabular-nums">
                {cls.totalSessions} buổi · tối đa {cls.capacity} học viên/lớp
              </p>
            )}
          </div>
          <div className="border-l-2 border-brand-orange pl-5 lg:col-span-8">
            <p className="font-sans text-[15.5px] leading-[1.65] text-text-primary sm:text-[17px]">
              {cls.outcome}
            </p>
          </div>
        </div>
      </section>

      {/* 3. BOLD BRAND MARQUEE DIVIDER (Public view only so portal stays compact) */}
      {!isMember && (
        <div className="border-b border-border-divider bg-[#050505] py-3.5">
          <Marquee durationSeconds={24} gapRem={2.5}>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="inline-flex items-center gap-3 font-display text-[17px] font-bold italic tracking-[0.06em] text-brand-orange uppercase"
              >
                <img src={boltIcon} alt="" width={16} height={16} className="shrink-0" />
                <span>KINETRA SPORTS CENTER</span>
                <span className="text-white/25">·</span>
                <span className="text-text-primary">{cls.name}</span>
              </div>
            ))}
          </Marquee>
        </div>
      )}

      {/* 4. MAIN TWO-COLUMN BODY + STICKY ENROLLMENT PASS */}
      <div
        className={
          isMember
            ? 'grid grid-cols-1 items-start gap-[28px] pt-8 xl:grid-cols-[1fr_370px]'
            : 'mx-auto grid w-full max-w-[1280px] grid-cols-1 items-start gap-[36px] px-6 py-12 lg:px-[80px] xl:grid-cols-[1fr_380px]'
        }
      >
        {/* Left Column: Syllabus + Schedule + Coach Spotlight */}
        <div className="flex flex-col gap-12">
          {/* Syllabus — Numbered Editorial Modules */}
          <section className="flex flex-col gap-6">
            <div className="flex items-end justify-between gap-4 border-b border-border-divider pb-4">
              <div>
                <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-brand-orange uppercase">
                  Nội dung đào tạo
                </p>
                <h3 className="mt-1 font-display text-[24px] font-bold uppercase text-text-primary sm:text-[28px]">
                  ĐỀ CƯƠNG KHÓA HỌC
                </h3>
              </div>
              {cls.totalSessions > 0 && (
                <span className="font-display text-[14px] font-bold italic tabular-nums text-text-muted uppercase">
                  {cls.totalSessions} BUỔI
                </span>
              )}
            </div>

            {syllabusModules.length === 0 ? (
              <p className="font-sans text-[14px] text-text-muted">
                Đề cương chi tiết sẽ được HLV gửi trước buổi khai giảng.
              </p>
            ) : (
              <div className="flex flex-col gap-3.5">
                {syllabusModules.map((week, idx) => (
                  <div
                    key={week.label}
                    className="group flex items-start gap-4 rounded-[4px] border border-border-default bg-[#0c0c0e] p-5 transition-colors hover:border-brand-orange/45"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] bg-brand-orange font-display text-[15px] font-bold tabular-nums text-text-inverse">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="font-display text-[15px] font-bold italic uppercase text-brand-orange">
                        {week.label}
                      </p>
                      <p className="whitespace-pre-wrap font-sans text-[14px] leading-[1.6] text-text-secondary">
                        {week.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Preview Sessions — Clean 2-col Compact Grid */}
          <section className="flex flex-col gap-5">
            <div className="flex items-end justify-between gap-4 border-b border-border-divider pb-4">
              <div>
                <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-brand-orange uppercase">
                  Lịch học dự kiến
                </p>
                <h3 className="mt-1 font-display text-[24px] font-bold uppercase text-text-primary sm:text-[28px]">
                  CÁC BUỔI HỌC TRONG KHÓA
                </h3>
              </div>
              <span className="font-sans text-[12.5px] font-medium tabular-nums text-text-muted">
                {cls.previewSessions.length < cls.totalSessions
                  ? `${cls.previewSessions.length} / ${cls.totalSessions} buổi`
                  : `${cls.previewSessions.length} buổi`}
              </span>
            </div>

            {cls.previewSessions.length === 0 ? (
              <p className="font-sans text-[14px] text-text-muted">
                Đang cập nhật lịch từng buổi học.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visibleSessions.map((ses) => (
                    <div
                      key={ses.index}
                      className="flex items-center justify-between gap-3 rounded-[3px] border border-border-divider bg-[#0c0c0e] px-4 py-3 font-sans text-[13px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-display text-[14px] font-bold tabular-nums text-brand-orange">
                          {String(ses.index).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-text-primary">{ses.dayLabel}</p>
                          <p className="truncate text-[12px] text-text-muted">{ses.roomName}</p>
                        </div>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums text-text-secondary">
                        {ses.timeRange}
                      </span>
                    </div>
                  ))}
                </div>

                {cls.previewSessions.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllSessions((prev) => !prev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 self-start font-sans text-[13px] font-medium text-brand-orange transition-opacity hover:opacity-80"
                  >
                    <span>
                      {showAllSessions
                        ? 'Thu gọn lịch buổi học'
                        : `Xem toàn bộ ${cls.previewSessions.length} buổi`}
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 transition-transform ${showAllSessions ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </>
            )}
          </section>

          {/* Instructor Spotlight Card (HT Fitness Institute numbered portrait style) */}
          <section className="flex flex-col gap-5">
            <div className="border-b border-border-divider pb-4">
              <p className="font-sans text-[11px] font-semibold tracking-[0.12em] text-brand-orange uppercase">
                Giảng dạy trực tiếp
              </p>
              <h3 className="mt-1 font-display text-[24px] font-bold uppercase text-text-primary sm:text-[28px]">
                HUẤN LUYỆN VIÊN PHỤ TRÁCH
              </h3>
            </div>

            <div className="grid grid-cols-1 overflow-hidden rounded-[4px] border border-border-default bg-[#0c0c0e] sm:grid-cols-[220px_1fr]">
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#141416] sm:aspect-auto sm:h-full">
                <img
                  src={coachAvatar}
                  alt={coachDisplayName}
                  className="h-full w-full object-cover object-top"
                />
              </div>

              <div className="flex flex-col justify-between gap-5 p-6">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex h-7 items-center justify-center rounded-[2px] bg-brand-orange px-2 font-display text-[12px] font-bold tracking-[0.06em] text-text-inverse uppercase">
                      HLV
                    </span>
                    <h4 className="font-display text-[22px] font-bold italic uppercase text-text-primary">
                      {coachDisplayName}
                    </h4>
                  </div>

                  {showCoachRating && (
                    <div className="inline-flex items-center gap-1.5 font-sans text-[13px] font-medium text-brand-orange tabular-nums">
                      <Star aria-hidden="true" className="h-3.5 w-3.5 fill-brand-orange" />
                      <span>
                        {cls.coachRating!.toFixed(1).replace('.', ',')} / 5,0 ({cls.coachReviewCount}{' '}
                        đánh giá)
                      </span>
                    </div>
                  )}

                  <p className="font-sans text-[13.5px] leading-[1.65] text-text-secondary">
                    {cls.coachBio}
                  </p>
                </div>

                <div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      if (cls.coachId) onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: cls.coachId })
                      else onNavigate(ROUTES.PUBLIC.COACHES)
                    }}
                  >
                    XEM HỒ SƠ HLV
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Right Enrollment Pass Card */}
        <aside className="sticky top-[96px]">
          <SpotlightCard
            spotlightColor="rgba(255, 122, 0, 0.2)"
            className="relative overflow-hidden rounded-[4px] border border-brand-orange/80 bg-[linear-gradient(155deg,#18110b_0%,#0e0e11_48%,#0a0a0c_100%)] shadow-[0_24px_56px_-24px_rgba(255,122,0,0.45)]"
          >
            <BorderBeam durationSeconds={7} className="rounded-[4px]" />
            <div
              aria-hidden="true"
              className="h-[3px] w-full bg-gradient-to-r from-brand-orange via-[#ff9d42] to-brand-orange"
            />

            {/* Upper Pass Section */}
            <div className="flex flex-col gap-4 px-7 pt-6 pb-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-sans text-[11px] font-semibold tracking-[0.14em] text-brand-orange uppercase">
                  <img src={boltIcon} alt="" width={12} height={12} className="shrink-0" />
                  <span>TRỌN KHÓA · {sessionCountLabel}</span>
                </span>
                <span
                  className={`shrink-0 font-sans text-[12px] font-medium tabular-nums ${
                    isAlmostFull ? 'text-brand-orange' : 'text-text-secondary'
                  }`}
                >
                  {isAlmostFull
                    ? `Sắp đầy · ${remaining}/${cls.capacity}`
                    : `Còn ${remaining}/${cls.capacity} chỗ`}
                </span>
              </div>

              <p
                className={`whitespace-nowrap font-display text-[36px] font-bold leading-none tracking-[-0.02em] tabular-nums ${
                  cls.priceVnd === 0 ? 'text-status-success' : 'text-text-primary'
                }`}
              >
                {cls.priceVnd === 0 ? '0 ₫ · MIỄN PHÍ' : <AnimatedVnd value={cls.priceVnd} />}
              </p>
            </div>

            {/* Perforated Ticket Tear-Line */}
            <div className="relative flex items-center" aria-hidden="true">
              <span className="absolute -left-[10px] h-[20px] w-[20px] rounded-full border-r border-brand-orange/50 bg-bg-canvas" />
              <div className="mx-4 w-full border-t border-dashed border-white/[0.12]" />
              <span className="absolute -right-[10px] h-[20px] w-[20px] rounded-full border-l border-brand-orange/50 bg-bg-canvas" />
            </div>

            {/* Lower Pass Stub */}
            <div className="flex flex-col gap-5 px-7 pt-5 pb-7">
              <dl className="flex flex-col gap-3 font-sans text-[13px]">
                <div className="flex items-start gap-2.5">
                  <Calendar aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                      Khai giảng
                    </dt>
                    <dd className="font-medium tabular-nums text-text-primary">
                      {formatDateVn(cls.startDateIso)} (tự tránh ngày lễ)
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                      Lịch học
                    </dt>
                    <dd className="font-medium text-text-primary">{cls.scheduleRuleLabel}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                      Phòng tập &amp; Sĩ số
                    </dt>
                    <dd className="font-medium text-text-primary">
                      {cls.roomName} · tối đa {cls.capacity} học viên
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Dumbbell aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-text-muted" />
                  <div>
                    <dt className="text-[11px] font-semibold tracking-[0.06em] text-text-muted uppercase">
                      Thiết bị
                    </dt>
                    <dd className="font-medium text-text-primary">{cls.roomEquipmentSummary}</dd>
                  </div>
                </div>
              </dl>

              {!bookingError && !isAlreadyEnrolled && preCheckReasons.length > 0 ? (
                <InlineBanner
                  variant="warning"
                  title="Lưu ý trước khi đăng ký"
                  description={preCheckReasons.join(' ')}
                />
              ) : null}

              {bookingError ? (
                <InlineBanner
                  variant="error"
                  title="Không thể đăng ký lớp"
                  description={bookingError.message}
                  actionLabel={bookingError.existingOrderId ? 'MỞ ĐƠN ĐANG CHỜ THANH TOÁN' : undefined}
                  onAction={
                    bookingError.existingOrderId
                      ? () =>
                          onNavigate(ROUTES.MEMBER.PAYMENT_QR, {
                            orderId: bookingError.existingOrderId ?? '',
                          })
                      : undefined
                  }
                />
              ) : null}

              {isStaff ? (
                <p className="rounded-[3px] border border-border-subtle bg-bg-elevated px-3 py-2.5 text-center font-sans text-[12px] text-text-muted">
                  Nhân sự chỉ xem thông tin lớp học
                </p>
              ) : isAlreadyEnrolled ? (
                <Button
                  type="button"
                  variant="secondary"
                  fullWidth
                  onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
                >
                  ĐÃ ĐĂNG KÝ · XEM LỊCH HỌC
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  fullWidth
                  disabled={isBooking}
                  isLoading={isBooking}
                  loadingText="ĐANG XỬ LÝ..."
                  onClick={handleRequestEnroll}
                >
                  {cls.priceVnd === 0 ? 'ĐĂNG KÝ MIỄN PHÍ NGAY' : 'ĐĂNG KÝ LỚP NGAY'}
                </Button>
              )}

              <p className="font-sans text-[12px] leading-[1.55] text-text-muted">
                Không cần mua gói thành viên.{' '}
                {cls.priceVnd === 0
                  ? 'Lớp 0 ₫ được xác nhận ghi danh ngay.'
                  : 'Chỗ được giữ đến khi đơn hết hạn (đồng hồ đếm ngược hiển thị trên đơn thanh toán).'}
              </p>
              <div data-testid="class-refund-policy" className="font-sans text-[12px] leading-[1.55] text-text-muted">
                <p className="font-semibold text-text-secondary">Chính sách hủy và hoàn tiền</p>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {cancelRefundPolicyLines(refundCutoffHours).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          </SpotlightCard>
        </aside>
      </div>

      {/* UC27 Enrollment Confirmation Modal */}
      {confirmEnrollOpen && (
        <ManagementDialog
          title="Xác nhận đăng ký lớp học"
          compact
          onClose={() => {
            if (!isBooking) setConfirmEnrollOpen(false)
          }}
        >
          <div className="flex flex-col gap-[16px]">
            <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
              {cls.name}
            </h3>

            <div className="flex flex-col gap-[8px] rounded-[4px] border border-border-subtle bg-bg-elevated p-[14px] font-sans text-[13px]">
              <p className="text-text-secondary">
                Lịch học: <strong className="text-text-primary">{cls.scheduleRuleLabel}</strong>
              </p>
              <p className="text-text-secondary">
                Khai giảng:{' '}
                <strong className="text-text-primary">{formatDateVn(cls.startDateIso)}</strong>
              </p>
              <p className="text-text-secondary">
                Học phí trọn khóa:{' '}
                <strong className="text-brand-orange">
                  {cls.priceVnd === 0 ? '0 ₫ (Miễn phí)' : formatVnd(cls.priceVnd)}
                </strong>
              </p>
            </div>

            <p className="font-sans text-[12px] leading-[1.55] text-text-muted">
              {cls.priceVnd === 0
                ? 'Bạn sẽ được ghi danh chính thức ngay sau khi xác nhận.'
                : `Hệ thống sẽ tạo đơn thanh toán giữ chỗ; thời hạn hiển thị trên đơn. ${cancelRefundSummary(refundCutoffHours)}`}
            </p>

            <div className="flex items-center justify-end gap-[10px] border-t border-border-divider pt-[12px]">
              <Button
                type="button"
                variant="secondary"
                disabled={isBooking}
                onClick={() => setConfirmEnrollOpen(false)}
              >
                HỦY
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={isBooking}
                isLoading={isBooking}
                loadingText="ĐANG ĐĂNG KÝ..."
                onClick={() => {
                  void handleConfirmBookClass()
                }}
              >
                XÁC NHẬN ĐĂNG KÝ
              </Button>
            </div>
          </div>
        </ManagementDialog>
      )}
    </motion.div>
  )

  if (isMember) {
    return (
      <MemberPortalLayout
        activeNav="classes"
        title="CHI TIẾT LỚP HỌC"
        subtitle="Đề cương, lịch học, HLV phụ trách và đăng ký giữ chỗ."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {body}
      </MemberPortalLayout>
    )
  }

  return (
    <PublicLayout activeNav="classes" onNavigate={onNavigate}>
      {body}
    </PublicLayout>
  )
}
