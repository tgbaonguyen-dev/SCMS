import { useEffect, useState } from 'react'
import classBannerBoxing from '@/assets/images/class-banner-boxing.png'
import coachSwimmingHiit from '@/assets/images/coach-swimming-hiit.jpg'
import coachYogaPilates from '@/assets/images/coach-yoga-pilates.jpg'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { resolveCoachAvatar } from '@/features/catalog/utils/coachAvatar'
import {
  getPublicClassDetailApi,
  mapPublicClassDtoToUi,
} from '@/features/scheduling/api/schedulingApi'
import type { OpenClassItem } from '@/features/scheduling/types/scheduling.types'
import { useAuth } from '@/hooks/useAuth'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'

export interface ClassDetailPageProps {
  classId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function resolveClassBanner(sportName: string, className: string): string {
  const haystack = `${sportName} ${className}`.toLowerCase()
  if (haystack.includes('bơi') || haystack.includes('swim')) {
    return coachSwimmingHiit
  }
  if (haystack.includes('yoga') || haystack.includes('pilates')) {
    return coachYogaPilates
  }
  return classBannerBoxing
}

/**
 * Screen: P03 · Chi tiết lớp & Đăng ký (Normal 29:158 + Full 80:4) | UC09, UC27
 */
export function ClassDetailPage({ classId, onNavigate, onLoggedOut }: ClassDetailPageProps) {
  const { session, isAuthenticated } = useAuth()
  const { openClasses, enrollments, bookClass } = useMemberPortal()
  const { showToast } = useToast()

  const isMember = isAuthenticated && session?.user.role === USER_ROLE.Member
  const isStaff = isAuthenticated && session?.user.role !== USER_ROLE.Member

  const [bookingError, setBookingError] = useState<{
    message: string
    existingOrderId?: string
  } | null>(null)
  const [detailedClass, setDetailedClass] = useState<OpenClassItem | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [confirmEnrollOpen, setConfirmEnrollOpen] = useState(false)
  const [isBooking, setIsBooking] = useState(false)

  const targetClassId = classId ?? openClasses[0]?.id

  useEffect(() => {
    if (env.useMockApi || !targetClassId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setIsLoadingDetail(true)
      void getPublicClassDetailApi(targetClassId, controller.signal)
        .then((dto) => {
          if (!controller.signal.aborted) {
            setDetailedClass(mapPublicClassDtoToUi(dto))
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setDetailedClass(null)
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsLoadingDetail(false)
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [targetClassId])

  const cls =
    (detailedClass && (!targetClassId || detailedClass.id === targetClassId)
      ? detailedClass
      : openClasses.find((item) => item.id === targetClassId) ?? openClasses[0]) ?? null

  if (!cls) {
    const emptyState = (
      <div className="flex flex-col items-center gap-4 rounded-[4px] border border-border-subtle bg-bg-elevated p-10 text-center">
        <p className="font-sans text-[15px] text-text-secondary">
          {isLoadingDetail
            ? 'Đang tải thông tin chi tiết lớp học...'
            : 'Không tìm thấy thông tin lớp học.'}
        </p>
        <Button type="button" variant="secondary" onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}>
          QUAY LẠI DANH SÁCH LỚP
        </Button>
      </div>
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
        <div className="mx-auto max-w-[1320px] px-[24px] py-[44px] lg:px-[80px]">{emptyState}</div>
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
  const bannerImage = resolveClassBanner(cls.sportName, cls.name)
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
          description: 'Hoàn tất thanh toán VietQR trong 15 phút để giữ chỗ chính thức.',
        })
        onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: result.data.order.id })
      }
    } finally {
      setIsBooking(false)
    }
  }

  const body = isFull ? (
    /* FULL CAPACITY STATE — Figma 80:4 (P03 · Chi tiết lớp — Đã đầy chỗ) */
    <div className="flex flex-col gap-[24px]">
      <div className="flex items-center gap-[8px] font-sans text-[13px] font-medium text-text-muted">
        <button
          type="button"
          onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
          className="cursor-pointer transition-colors hover:text-brand-orange"
        >
          Lớp học
        </button>
        <span>/</span>
        <span>{cls.sportName}</span>
        <span>/</span>
        <span className="text-text-secondary">{cls.name}</span>
      </div>

      <div className="grid grid-cols-1 items-start gap-[28px] xl:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-[20px]">
          <div className="flex flex-wrap items-center gap-[14px]">
            <StatusDot
              tone="warning"
              label={`${cls.sportName.toUpperCase()} · ${cls.level.toUpperCase()}`}
            />
            <StatusDot
              tone="danger"
              label={`ĐÃ ĐẦY CHỖ (${cls.enrolledCount} / ${cls.capacity} HV)`}
              textClassName="text-status-danger"
            />
          </div>

          <h2 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[36px]">
            {cls.name}
          </h2>

          <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
            Khai giảng {formatDateVn(cls.startDateIso)} · {cls.scheduleRuleLabel} · {cls.roomName} ·
            HLV {cls.coachName}.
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

          <div className="flex flex-col gap-[14px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[24px] backdrop-blur-[8px]">
            <h3 className="font-display text-[16px] font-bold uppercase text-text-primary">
              LỚP ĐANG MỞ ĐĂNG KÝ GỢI Ý
            </h3>

            <div className="flex flex-col gap-[12px]">
              {alternativeClasses.map((alt) => {
                const altRem = Math.max(0, alt.capacity - alt.enrolledCount)
                return (
                  <div
                    key={alt.id}
                    className="flex flex-col justify-between gap-3 rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(12,14,18,0.75)] p-[16px] sm:flex-row sm:items-center"
                  >
                    <div className="flex flex-col gap-[4px]">
                      <p className="font-sans text-[14px] font-semibold text-text-primary">
                        {alt.name}
                      </p>
                      <p className="font-sans text-[12px] text-text-secondary">
                        Khai giảng {formatDateVn(alt.startDateIso)} · {alt.scheduleRuleLabel} ·{' '}
                        {alt.priceVnd === 0 ? 'Miễn phí' : formatVnd(alt.priceVnd)}
                      </p>
                    </div>

                    <div className="flex items-center gap-[12px]">
                      <StatusDot
                        tone="success"
                        label={`Còn ${altRem} / ${alt.capacity} chỗ`}
                        textClassName="text-text-secondary"
                      />
                      <Button
                        type="button"
                        variant="secondary"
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
        </div>

        {/* Right Full Summary Card (Figma 80:46) */}
        <aside className="flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(19,22,28,0.78)] p-[28px] backdrop-blur-[8px]">
          <StatusDot tone="danger" label="ĐÃ ĐẦY CHỖ" textClassName="text-status-danger" />
          <p className="font-display text-[32px] font-bold leading-[1.2] text-text-muted">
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
        </aside>
      </div>
    </div>
  ) : (
    /* NORMAL AVAILABLE STATE — Figma 29:158 (P03 · Chi tiết lớp) */
    <div className="flex flex-col gap-[24px]">
      <div className="flex items-center gap-[8px] font-sans text-[13px] font-medium text-text-muted">
        <button
          type="button"
          onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
          className="cursor-pointer transition-colors hover:text-brand-orange"
        >
          Lớp học
        </button>
        <span>/</span>
        <span>{cls.sportName}</span>
        <span>/</span>
        <span className="text-text-secondary">{cls.name}</span>
      </div>

      <div className="grid grid-cols-1 items-start gap-[28px] xl:grid-cols-[1fr_380px]">
        {/* Left Details Column (Figma 29:184) */}
        <div className="flex flex-col gap-[24px]">
          {/* Banner (Figma 29:186) */}
          <div className="relative h-[240px] w-full overflow-hidden rounded-[4px] border border-border-subtle bg-[#0a0a0a] sm:h-[260px]">
            <img
              src={bannerImage}
              alt={cls.name}
              className="h-full w-full scale-[1.03] object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[rgba(8,8,8,0.25)] to-[rgba(8,8,8,0.95)]" />
            <div className="absolute inset-x-[24px] bottom-[24px] flex flex-col gap-[8px]">
              <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                {cls.sportName} · {cls.level}
                {cls.totalSessions > 0 ? ` · ${cls.totalSessions} BUỔI HỌC` : ''}
              </p>
              <h2 className="font-display text-[30px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[38px]">
                {cls.name}
              </h2>
            </div>
          </div>

          {/* Outcome Section (Figma 29:190) */}
          <section className="flex flex-col gap-[12px] rounded-[4px] border border-border-subtle bg-bg-surface p-[24px]">
            <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
              MỤC TIÊU ĐẦU RA
            </h3>
            <p className="font-sans text-[14px] leading-[1.6] text-text-secondary">{cls.outcome}</p>
          </section>

          {/* Syllabus Section (Figma 29:193) */}
          <section className="flex flex-col gap-[14px] rounded-[4px] border border-border-subtle bg-bg-surface p-[24px]">
            <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
              ĐỀ CƯƠNG KHÓA HỌC{cls.totalSessions > 0 ? ` (${cls.totalSessions} BUỔI)` : ''}
            </h3>
            {cls.syllabus.length === 0 ? (
              <p className="font-sans text-[13px] text-text-muted">
                Đề cương chi tiết sẽ được Huấn luyện viên gửi trước buổi khai giảng.
              </p>
            ) : (
              <div className="flex flex-col gap-[12px]">
                {cls.syllabus.map((week) => (
                  <div
                    key={week.label}
                    className="grid grid-cols-1 gap-[6px] border-b border-border-subtle/60 pb-[10px] last:border-b-0 last:pb-0 sm:grid-cols-[160px_1fr] sm:gap-[16px]"
                  >
                    <p className="font-sans text-[13px] font-medium text-brand-orange">
                      {week.label}
                    </p>
                    <p className="whitespace-pre-wrap font-sans text-[14px] leading-[1.55] text-text-secondary">
                      {week.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Preview Sessions Section (Figma 32:217) */}
          <section className="flex flex-col gap-[12px] rounded-[4px] border border-border-subtle bg-bg-surface p-[24px]">
            <h3 className="font-display text-[20px] font-bold uppercase text-text-primary">
              LỊCH CÁC BUỔI DỰ KIẾN (
              {cls.previewSessions.length < cls.totalSessions
                ? `${cls.previewSessions.length} / ${cls.totalSessions} BUỔI`
                : `${cls.previewSessions.length} BUỔI`}
              )
            </h3>
            {cls.previewSessions.length === 0 ? (
              <p className="font-sans text-[13px] text-text-muted">
                Đang cập nhật lịch từng buổi học.
              </p>
            ) : (
              <div className="flex flex-col divide-y divide-border-subtle/60">
                {cls.previewSessions.map((ses) => (
                  <div
                    key={ses.index}
                    className="grid grid-cols-2 gap-2 py-[10px] font-sans text-[13px] sm:grid-cols-4 sm:items-center"
                  >
                    <span className="font-medium text-brand-orange">
                      Buổi {String(ses.index).padStart(2, '0')}
                    </span>
                    <span className="text-text-primary">{ses.dayLabel}</span>
                    <span className="text-text-secondary">{ses.timeRange}</span>
                    <span className="text-text-muted sm:text-right">{ses.roomName}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Coach Mini Card (Figma 29:207) — clickable to open P05 Coach Detail */}
          <section
            role="button"
            tabIndex={0}
            onClick={() =>
              cls.coachId
                ? onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: cls.coachId })
                : onNavigate(ROUTES.PUBLIC.COACHES)
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                if (cls.coachId) onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: cls.coachId })
                else onNavigate(ROUTES.PUBLIC.COACHES)
              }
            }}
            className="flex cursor-pointer flex-col justify-between gap-[16px] rounded-[4px] border border-border-subtle bg-bg-surface p-[20px] transition-colors hover:border-brand-orange/60 sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-[16px]">
              <img
                src={coachAvatar}
                alt={cls.coachName}
                className="h-[72px] w-[72px] shrink-0 rounded-[4px] object-cover"
              />
              <div className="flex flex-col gap-[4px]">
                <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                  Huấn luyện viên phụ trách
                </p>
                <p className="font-display text-[20px] font-bold uppercase text-text-primary">
                  {cls.coachName}
                  {showCoachRating
                    ? ` · ${cls.coachRating!.toFixed(1).replace('.', ',')} / 5,0 (${cls.coachReviewCount} đánh giá)`
                    : ''}
                </p>
                <p className="font-sans text-[13px] text-text-secondary">{cls.coachBio}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={(e) => {
                e.stopPropagation()
                if (cls.coachId) onNavigate(ROUTES.PUBLIC.COACH_DETAIL, { coachId: cls.coachId })
                else onNavigate(ROUTES.PUBLIC.COACHES)
              }}
            >
              XEM HỒ SƠ HLV
            </Button>
          </section>
        </div>

        {/* Sticky Right Enroll Summary Card (top-[96px] clears 80px sticky PublicLayout navbar) */}
        <aside className="sticky top-[96px] flex flex-col gap-[16px] rounded-[4px] border-[1.5px] border-brand-orange bg-bg-surface p-[28px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
              TRỌN KHÓA {sessionCountLabel}
            </span>
            <StatusDot
              tone={isAlmostFull ? 'warning' : 'success'}
              label={
                isAlmostFull
                  ? `Sắp đầy · ${remaining}/${cls.capacity}`
                  : `Còn ${remaining}/${cls.capacity} chỗ`
              }
              textClassName={isAlmostFull ? 'text-brand-orange' : 'text-status-success'}
            />
          </div>

          <p
            className={`font-display text-[30px] font-bold leading-[1.2] ${
              cls.priceVnd === 0 ? 'text-status-success' : 'text-text-primary'
            }`}
          >
            {cls.priceVnd === 0 ? '0 ₫ · MIỄN PHÍ' : formatVnd(cls.priceVnd)}
          </p>

          <div className="h-px w-full bg-border-subtle" />

          <dl className="flex flex-col gap-[12px]">
            <div>
              <dt className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                Khai giảng
              </dt>
              <dd className="font-sans text-[13px] font-medium text-text-primary">
                {formatDateVn(cls.startDateIso)} (tự bỏ qua ngày lễ)
              </dd>
            </div>
            <div>
              <dt className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                Lịch học
              </dt>
              <dd className="font-sans text-[13px] font-medium text-text-primary">
                {cls.scheduleRuleLabel}
              </dd>
            </div>
            <div>
              <dt className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                Phòng tập &amp; Sĩ số
              </dt>
              <dd className="font-sans text-[13px] font-medium text-text-primary">
                {cls.roomName} · Sĩ số tối đa {cls.capacity} học viên
              </dd>
            </div>
            <div>
              <dt className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
                Thiết bị phòng
              </dt>
              <dd className="font-sans text-[13px] font-medium text-text-primary">
                {cls.roomEquipmentSummary}
              </dd>
            </div>
          </dl>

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
              Nhân sự chỉ xem thông tin lớp học (UC19)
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
            Không cần mua gói thành viên (BR-1).{' '}
            {cls.priceVnd === 0
              ? 'Lớp 0 ₫ được xác nhận ghi danh ngay lập tức (FR-3.9).'
              : 'Thanh toán VietQR giữ chỗ 15 phút. Không hoàn tiền khi học viên tự hủy (BR-5).'}
          </p>
        </aside>
      </div>

      {/* UC27 Enrollment Confirmation Modal */}
      {confirmEnrollOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xác nhận đăng ký lớp học"
        >
          <div className="flex w-full max-w-[480px] flex-col gap-[16px] rounded-[6px] border border-border-strong bg-bg-elevated p-[24px]">
            <div>
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.5px] text-brand-orange">
                UC27 · XÁC NHẬN ĐĂNG KÝ LỚP HỌC
              </p>
              <h3 className="mt-1 font-display text-[22px] font-bold uppercase text-text-primary">
                {cls.name}
              </h3>
            </div>

            <div className="flex flex-col gap-[8px] rounded-[4px] border border-border-default bg-bg-surface p-[14px] font-sans text-[13px]">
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
                ? 'Bạn sẽ được ghi danh chính thức ngay sau khi xác nhận (FR-3.9).'
                : 'Hệ thống sẽ tạo đơn thanh toán VietQR giữ chỗ trong 15 phút. Lưu ý: không hoàn tiền khi học viên tự hủy sau khi đã thanh toán (BR-5).'}
            </p>

            <div className="flex items-center justify-end gap-[10px] border-t border-border-default pt-[12px]">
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
        </div>
      )}
    </div>
  )

  if (isMember) {
    return (
      <MemberPortalLayout
        activeNav="classes"
        title="CHI TIẾT LỚP HỌC"
        subtitle="Xem đề cương, huấn luyện viên, lịch buổi học và xác nhận giữ chỗ trực tuyến."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {body}
      </MemberPortalLayout>
    )
  }

  return (
    <PublicLayout activeNav="classes" onNavigate={onNavigate}>
      <div className="mx-auto max-w-[1320px] px-[24px] py-[44px] lg:px-[80px]">{body}</div>
    </PublicLayout>
  )
}
