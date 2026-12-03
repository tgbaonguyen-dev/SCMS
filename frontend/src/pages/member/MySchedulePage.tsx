import { useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS, type PaymentOrder } from '@/features/payments/types/payment.types'
import type {
  MemberClassSession,
  MemberEnrollment,
} from '@/features/scheduling/types/scheduling.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { addDaysIso, formatDateVn } from '@/utils/date'
import { formatMmSs } from '@/utils/format'

export interface MySchedulePageProps {
  initialTab?: 'week' | 'month' | 'pending'
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const WEEK_DAYS = [
  { dayOfWeek: 1, label: 'Thứ 2' },
  { dayOfWeek: 2, label: 'Thứ 3' },
  { dayOfWeek: 3, label: 'Thứ 4' },
  { dayOfWeek: 4, label: 'Thứ 5' },
  { dayOfWeek: 5, label: 'Thứ 6' },
  { dayOfWeek: 6, label: 'Thứ 7' },
  { dayOfWeek: 7, label: 'Chủ nhật' },
] as const

const TIME_MARKERS = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00']
const BASE_MONDAY_ISO = '2026-11-30'
const GRID_START_HOUR = 6
const PX_PER_HOUR = 36

function parseHourDecimal(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr ?? '6')
  const m = Number(mStr ?? '0')
  return h + m / 60
}

function getSportTheme(sportName: string): {
  bg: string
  bar: string
  metaText: string
  dotColor: string
} {
  const lower = sportName.toLowerCase()
  if (lower.includes('boxing')) {
    return {
      bg: 'bg-[rgba(37,23,14,0.96)]',
      bar: 'bg-[#ff7a00]',
      metaText: 'text-[#ffad66]',
      dotColor: '#ff7a00',
    }
  }
  if (lower.includes('pilates') || lower.includes('yoga')) {
    return {
      bg: 'bg-[rgba(15,34,28,0.96)]',
      bar: 'bg-[#0fba82]',
      metaText: 'text-[#6bdeb5]',
      dotColor: '#0fba82',
    }
  }
  if (lower.includes('bơi')) {
    return {
      bg: 'bg-[rgba(24,25,45,0.96)]',
      bar: 'bg-[#828cf7]',
      metaText: 'text-[#b5bdfc]',
      dotColor: '#828cf7',
    }
  }
  return {
    bg: 'bg-[rgba(17,31,42,0.96)]',
    bar: 'bg-[#38bdf7]',
    metaText: 'text-[#8ad9fa]',
    dotColor: '#38bdf7',
  }
}

interface PendingOrderRowProps {
  order: PaymentOrder
  onPay: (orderId: string) => void
  onCancel: (orderId: string) => void
}

function PendingOrderRow({ order, onPay, onCancel }: PendingOrderRowProps) {
  const { secondsLeft, isExpired } = useOrderCountdown(order.expiresAtMs, true)

  return (
    <div className="flex flex-col justify-between gap-4 rounded-[4px] border border-brand-orange/40 bg-[#0d0d0d] p-[18px] sm:flex-row sm:items-center">
      <div className="flex flex-col gap-[4px]">
        <div className="flex flex-wrap items-center gap-[10px]">
          <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
            {order.orderCode}
          </span>
          <StatusDot
            tone={isExpired ? 'danger' : 'warning'}
            label={isExpired ? 'Đã hết hạn' : `Còn ${formatMmSs(secondsLeft)}`}
            textClassName={isExpired ? 'text-status-danger' : 'text-brand-orange'}
          />
        </div>
        <p className="font-display text-[18px] font-bold text-text-primary">{order.itemName}</p>
        <p className="font-sans text-[13px] text-text-secondary">
          {order.itemSubtitle} · Số tiền:{' '}
          <span className="font-semibold text-text-primary">{formatVnd(order.amountVnd)}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-[10px]">
        <Button type="button" variant="primary" disabled={isExpired} onClick={() => onPay(order.id)}>
          THANH TOÁN QR
        </Button>
        <Button type="button" variant="secondary" onClick={() => onCancel(order.id)}>
          HỦY ĐƠN
        </Button>
      </div>
    </div>
  )
}

/**
 * Screen: M07 · Lịch học của tôi (Tuần / Tháng / Đơn chờ thanh toán & Hủy đăng ký)
 * UC28, UC29 | Figma: 04 · Role — Member (150:30)
 */
export function MySchedulePage({
  initialTab = 'week',
  onNavigate,
  onLoggedOut,
}: MySchedulePageProps) {
  const {
    sessions,
    enrollments,
    orders,
    cancelledChoices,
    cancelPendingOrder,
    cancelPaidEnrollment,
  } = useMemberPortal()
  const { showToast } = useToast()

  const [viewMode, setViewMode] = useState<'week' | 'month' | 'pending'>(initialTab)
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [enrollmentToCancel, setEnrollmentToCancel] = useState<MemberEnrollment | null>(null)

  const pendingOrders = useMemo(
    () => orders.filter((item) => item.status === ORDER_STATUS.Pending),
    [orders],
  )
  const pendingCancelledChoice = cancelledChoices.find((item) => item.status === 'PendingChoice')

  const weekStartIso = addDaysIso(BASE_MONDAY_ISO, weekOffset * 7)
  const weekEndIso = addDaysIso(weekStartIso, 6)

  const weekDates = useMemo(
    () =>
      WEEK_DAYS.map((d, idx) => {
        const iso = addDaysIso(weekStartIso, idx)
        return {
          ...d,
          iso,
          shortDate: `${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
        }
      }),
    [weekStartIso],
  )

  const weekSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          s.status !== 'Cancelled' &&
          (weekOffset === 0
            ? s.dateIso >= weekStartIso && s.dateIso <= weekEndIso
            : s.dateIso >= weekStartIso && s.dateIso <= weekEndIso),
      ),
    [sessions, weekEndIso, weekOffset, weekStartIso],
  )

  const activeSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.status !== 'Cancelled')
        .sort((a, b) => `${a.dateIso}${a.startTime}`.localeCompare(`${b.dateIso}${b.startTime}`)),
    [sessions],
  )

  const selectedSession: MemberClassSession | undefined =
    sessions.find((s) => s.id === selectedSessionId) ?? weekSessions[0] ?? activeSessions[0]

  const handleCancelOrder = async (orderId: string) => {
    const res = await cancelPendingOrder(orderId)
    if (res.ok) {
      showToast({
        variant: 'info',
        title: 'Đã hủy đơn chờ thanh toán',
        description: 'Chỗ giữ tạm đã được trả lại cho lớp học.',
      })
    } else if (res.error) {
      showToast({
        variant: 'error',
        title: 'Không thể hủy đơn',
        description: res.error,
      })
    }
  }

  const handleConfirmCancelEnrollment = async () => {
    if (!enrollmentToCancel) return
    const res = await cancelPaidEnrollment(enrollmentToCancel.id)
    if (!res.ok) {
      showToast({
        variant: 'error',
        title: 'Không thể hủy đăng ký',
        description: res.error ?? 'Lớp đã bắt đầu học.',
      })
      setEnrollmentToCancel(null)
      return
    }
    showToast({
      variant: 'info',
      title: `Đã hủy lớp ${enrollmentToCancel.className}`,
      description: 'Các buổi học sắp tới đã được gỡ khỏi lịch của bạn (không hoàn tiền — BR-5).',
    })
    setEnrollmentToCancel(null)
  }

  return (
    <MemberPortalLayout
      activeNav="schedule"
      title="LỊCH HỌC CỦA TÔI"
      subtitle="Phân màu theo bộ môn · Nhấn vào từng buổi để xem chi tiết phòng, HLV hoặc hủy trước khai giảng."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Cancelled Class Action Banner (UC33) */}
      {pendingCancelledChoice ? (
        <InlineBanner
          variant="warning"
          title={`Lớp ${pendingCancelledChoice.className} đã bị trung tâm hủy — Cần chọn phương án`}
          description={`Đã thanh toán ${formatVnd(pendingCancelledChoice.paidAmountVnd)} · Còn ${pendingCancelledChoice.daysLeftToChoose} ngày để chọn Hoàn tiền 100% hoặc Chuyển lớp.`}
          actionLabel="CHỌN PHƯƠNG ÁN NGAY"
          onAction={() =>
            onNavigate(ROUTES.MEMBER.CANCELLED_CHOICE, { noticeId: pendingCancelledChoice.id })
          }
        />
      ) : null}

      {/* Top Control Bar (Figma 150:66) */}
      <section className="flex flex-col justify-between gap-[12px] rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[rgba(17,19,24,0.86)] px-[16px] py-[12px] backdrop-blur-[8px] lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-[10px]">
          <button
            type="button"
            onClick={() => setWeekOffset((prev) => prev - 1)}
            className="rounded-[4px] border border-[rgba(255,255,255,0.12)] bg-[#1c1f26] px-[14px] py-[8px] font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange"
          >
            Tuần trước
          </button>
          <span className="font-sans text-[13px] font-semibold text-text-primary">
            Tuần {weekStartIso.slice(8, 10)}/{weekStartIso.slice(5, 7)} – {weekEndIso.slice(8, 10)}/
            {weekEndIso.slice(5, 7)}/{weekEndIso.slice(0, 4)}
          </span>
          <button
            type="button"
            onClick={() => setWeekOffset((prev) => prev + 1)}
            className="rounded-[4px] border border-[rgba(255,255,255,0.12)] bg-[#1c1f26] px-[14px] py-[8px] font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange"
          >
            Tuần sau
          </button>
          {weekOffset !== 0 ? (
            <button
              type="button"
              onClick={() => setWeekOffset(0)}
              className="font-sans text-[12px] font-medium text-brand-orange hover:underline"
            >
              Về tuần hiện tại
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-[8px]">
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`rounded-[4px] px-[12px] py-[7px] font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'week'
                ? 'bg-brand-orange text-[#0a0a0a]'
                : 'border border-[rgba(255,255,255,0.1)] bg-[#1c1f26] text-text-secondary hover:text-text-primary'
            }`}
          >
            Tuần (Khung giờ)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={`rounded-[4px] px-[12px] py-[7px] font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'month'
                ? 'bg-brand-orange text-[#0a0a0a]'
                : 'border border-[rgba(255,255,255,0.1)] bg-[#1c1f26] text-text-secondary hover:text-text-primary'
            }`}
          >
            Tháng / Danh sách
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pending')}
            className={`rounded-[4px] px-[12px] py-[7px] font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'pending'
                ? 'bg-brand-orange text-[#0a0a0a]'
                : 'border border-[rgba(255,255,255,0.12)] bg-[#1c1f26] text-text-primary hover:border-brand-orange'
            }`}
          >
            Đơn chờ thanh toán ({pendingOrders.length})
          </button>
        </div>
      </section>

      {/* Main Tab Area */}
      {viewMode === 'pending' ? (
        <section className="flex flex-col gap-[14px] rounded-[6px] border border-[rgba(255,255,255,0.09)] bg-[rgba(17,19,24,0.88)] p-[24px] backdrop-blur-[8px]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                ĐƠN CHỜ THANH TOÁN ({pendingOrders.length})
              </h2>
              <p className="font-sans text-[13px] text-text-secondary">
                Đơn VietQR giữ chỗ trong 15 phút. Nếu không thanh toán, đơn sẽ tự hết hạn và trả
                lại chỗ.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
            >
              KHÁM PHÁ THÊM LỚP
            </Button>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="rounded-[4px] border border-border-subtle bg-[#0c0c0c] p-[28px] text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                Bạn không có đơn nào đang chờ thanh toán.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-[12px]">
              {pendingOrders.map((order) => (
                <PendingOrderRow
                  key={order.id}
                  order={order}
                  onPay={(orderId) => onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId })}
                  onCancel={handleCancelOrder}
                />
              ))}
            </div>
          )}
        </section>
      ) : viewMode === 'month' ? (
        <section className="flex flex-col gap-[14px] rounded-[6px] border border-[rgba(255,255,255,0.09)] bg-[rgba(17,19,24,0.88)] p-[24px] backdrop-blur-[8px]">
          <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
            DANH SÁCH CÁC BUỔI HỌC SẮP TỚI ({activeSessions.length} BUỔI)
          </h2>

          {activeSessions.length === 0 ? (
            <p className="font-sans text-[14px] text-text-secondary">
              Chưa có buổi học nào trong lịch. Hãy khám phá danh sách lớp đang mở để đăng ký.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle/60">
              {activeSessions.map((session) => {
                const theme = getSportTheme(session.sportName)
                const isSelected = selectedSession?.id === session.id
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => setSelectedSessionId(session.id)}
                    className={`flex flex-col justify-between gap-2 px-[12px] py-[14px] text-left transition-colors sm:flex-row sm:items-center ${
                      isSelected ? 'bg-[rgba(255,122,0,0.08)]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-[12px]">
                      <span
                        className="h-[34px] w-[4px] shrink-0 rounded-[2px]"
                        style={{ backgroundColor: theme.dotColor }}
                      />
                      <div>
                        <p className="font-sans text-[14px] font-semibold text-text-primary">
                          {session.className} · Buổi {session.sessionNumber}/{session.totalSessions}
                        </p>
                        <p className="font-sans text-[12px] text-text-secondary">
                          {formatDateVn(session.dateIso)} · {session.startTime}–{session.endTime} ·{' '}
                          {session.roomName} · Coach {session.coachName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-[8px]">
                      {session.isSubstituteCoach ? (
                        <span className="rounded-[3px] border border-brand-orange/40 bg-brand-orange/15 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-brand-orange">
                          HLV dạy thay
                        </span>
                      ) : null}
                      <span className="font-sans text-[12px] font-medium text-text-muted">
                        {session.sportName}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>
      ) : (
        /* WEEKLY TIME-GRID CALENDAR — Figma 150:78 */
        <div className="flex flex-col gap-[14px]">
          <div className="overflow-x-auto rounded-[6px] border border-[rgba(255,255,255,0.09)] bg-[rgba(17,19,24,0.88)] backdrop-blur-[8px]">
            <div className="min-w-[880px]">
              {/* Calendar Header */}
              <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-[rgba(255,255,255,0.09)] bg-[rgba(28,31,38,0.88)]">
                <div className="flex h-[44px] items-center justify-end pr-[10px] font-sans text-[12px] font-medium text-[#858c99]">
                  Giờ
                </div>
                {weekDates.map((day, idx) => {
                  const isHighlightedToday = weekOffset === 0 && idx === 0
                  return (
                    <div
                      key={day.iso}
                      className={`relative flex h-[44px] items-center justify-center border-l border-[rgba(255,255,255,0.06)] font-sans text-[12px] font-semibold ${
                        isHighlightedToday
                          ? 'bg-[rgba(255,122,0,0.12)] text-brand-orange'
                          : 'text-[#c2c7d1]'
                      }`}
                    >
                      {isHighlightedToday ? (
                        <span className="absolute inset-x-0 top-0 h-[2px] bg-brand-orange" />
                      ) : null}
                      {day.label} · {day.shortDate}
                    </div>
                  )
                })}
              </div>

              {/* Calendar Grid Body (06:00 -> 22:00 = 16 hours * 36px = 576px) */}
              <div
                className="relative grid grid-cols-[56px_repeat(7,1fr)]"
                style={{ height: `${16 * PX_PER_HOUR + 20}px` }}
              >
                {/* Time Labels Column */}
                <div className="relative">
                  {TIME_MARKERS.map((marker) => {
                    const topPx = (parseHourDecimal(marker) - GRID_START_HOUR) * PX_PER_HOUR + 8
                    return (
                      <span
                        key={marker}
                        style={{ top: `${topPx}px` }}
                        className="absolute right-[10px] -translate-y-1/2 font-sans text-[11px] text-[#858c99]"
                      >
                        {marker}
                      </span>
                    )
                  })}
                </div>

                {/* 7 Day Columns */}
                {weekDates.map((day, dayIdx) => {
                  const isHighlightedToday = weekOffset === 0 && dayIdx === 0
                  const daySessions = weekSessions.filter((s) => s.dateIso === day.iso)

                  return (
                    <div
                      key={day.iso}
                      className={`relative border-l border-[rgba(255,255,255,0.06)] ${
                        isHighlightedToday ? 'bg-[rgba(255,122,0,0.03)]' : ''
                      }`}
                    >
                      {/* Horizontal 2-hour guide lines */}
                      {TIME_MARKERS.map((marker) => {
                        const topPx = (parseHourDecimal(marker) - GRID_START_HOUR) * PX_PER_HOUR + 8
                        return (
                          <div
                            key={marker}
                            style={{ top: `${topPx}px` }}
                            className="pointer-events-none absolute inset-x-0 h-px bg-[rgba(255,255,255,0.05)]"
                          />
                        )
                      })}

                      {/* Session Blocks */}
                      {daySessions.map((session) => {
                        const startH = parseHourDecimal(session.startTime)
                        const endH = parseHourDecimal(session.endTime)
                        const topPx = Math.max(4, (startH - GRID_START_HOUR) * PX_PER_HOUR + 8)
                        const heightPx = Math.max(48, (endH - startH) * PX_PER_HOUR)
                        const theme = getSportTheme(session.sportName)
                        const isSelected = selectedSession?.id === session.id

                        return (
                          <button
                            key={session.id}
                            type="button"
                            onClick={() => setSelectedSessionId(session.id)}
                            style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                            className={`absolute inset-x-[4px] flex flex-col justify-center overflow-hidden rounded-[6px] border px-[10px] pl-[13px] text-left transition-all ${theme.bg} ${
                              isSelected
                                ? 'border-brand-orange ring-1 ring-brand-orange'
                                : 'border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.3)]'
                            }`}
                          >
                            <span
                              className={`absolute top-[5px] bottom-[5px] left-[4px] w-[3.5px] rounded-[2px] ${theme.bar}`}
                            />
                            <span className="truncate font-sans text-[12px] font-semibold text-[#f7f7fa]">
                              {session.className.split('—')[0]?.trim()}
                            </span>
                            <span className={`truncate font-sans text-[11px] font-medium ${theme.metaText}`}>
                              {session.startTime} · {session.roomName}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Legend Footer (Figma 150:143) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[rgba(17,19,24,0.86)] px-[16px] py-[10px] backdrop-blur-[8px]">
            <div className="flex flex-wrap items-center gap-[18px]">
              {[
                { label: 'Boxing', color: '#ff7a00' },
                { label: 'Pilates & Yoga', color: '#0fba82' },
                { label: 'HIIT & CrossFit', color: '#38bdf7' },
                { label: 'Bơi lội', color: '#828cf7' },
              ].map((legend) => (
                <span
                  key={legend.label}
                  className="flex items-center gap-[7px] font-sans text-[12px] font-medium text-[#c2c7d1]"
                >
                  <span
                    className="h-[7px] w-[7px] rounded-full"
                    style={{ backgroundColor: legend.color }}
                  />
                  {legend.label}
                </span>
              ))}
            </div>
            <p className="font-sans text-[12px] text-[#858c99]">
              {weekSessions.length} buổi trong tuần · Không trùng lịch (BR-2)
            </p>
          </div>
        </div>
      )}

      {/* Selected Session Detail + Enrolled Classes (UC28 Cancel Before Start) */}
      <section className="grid grid-cols-1 gap-[20px] xl:grid-cols-2">
        {/* Selected Session Inspector */}
        <div className="flex flex-col gap-[14px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
          <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
            CHI TIẾT BUỔI HỌC ĐANG CHỌN
          </p>
          {selectedSession ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-[20px] font-bold text-text-primary">
                  {selectedSession.className}
                </h3>
                <StatusDot
                  tone="success"
                  label={`Buổi ${selectedSession.sessionNumber}/${selectedSession.totalSessions}`}
                  textClassName="text-text-secondary"
                />
              </div>

              <dl className="grid grid-cols-2 gap-[12px] font-sans text-[13px]">
                <div>
                  <dt className="text-text-muted">Ngày & giờ</dt>
                  <dd className="font-medium text-text-primary">
                    {formatDateVn(selectedSession.dateIso)} · {selectedSession.startTime}–
                    {selectedSession.endTime}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Phòng tập</dt>
                  <dd className="font-medium text-text-primary">{selectedSession.roomName}</dd>
                </div>
                <div>
                  <dt className="text-text-muted">Huấn luyện viên</dt>
                  <dd className="font-medium text-text-primary">
                    {selectedSession.coachName}
                    {selectedSession.isSubstituteCoach ? ' (Dạy thay)' : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-text-muted">Bộ môn</dt>
                  <dd className="font-medium text-text-primary">{selectedSession.sportName}</dd>
                </div>
              </dl>

              <div className="pt-[4px]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId: selectedSession.classId })
                  }
                >
                  XEM ĐỀ CƯƠNG & CHI TIẾT LỚP
                </Button>
              </div>
            </>
          ) : (
            <p className="font-sans text-[14px] text-text-secondary">
              Chọn một buổi học trên lịch để xem chi tiết phòng tập và huấn luyện viên.
            </p>
          )}
        </div>

        {/* Enrolled Classes List with Cancel Option (UC28, BR-5) */}
        <div className="flex flex-col gap-[14px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px] backdrop-blur-[8px]">
          <div className="flex items-center justify-between gap-2">
            <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-text-muted uppercase">
              LỚP HỌC ĐÃ ĐĂNG KÝ ({enrollments.filter((e) => e.status === 'Enrolled').length})
            </p>
            <span className="font-sans text-[11px] text-text-muted">
              Hủy trước khai giảng · Không hoàn tiền (BR-5)
            </span>
          </div>

          <div className="flex flex-col gap-[10px]">
            {enrollments.map((enrollment) => (
              <div
                key={enrollment.id}
                className="flex flex-col justify-between gap-3 rounded-[4px] border border-border-subtle bg-[#0e0e0e] p-[14px] sm:flex-row sm:items-center"
              >
                <div className="flex flex-col gap-[2px]">
                  <p className="font-sans text-[14px] font-semibold text-text-primary">
                    {enrollment.className}
                  </p>
                  <p className="font-sans text-[12px] text-text-secondary">
                    {enrollment.scheduleRuleLabel} · {enrollment.roomName} · Khai giảng{' '}
                    {formatDateVn(enrollment.startDateIso)}
                  </p>
                </div>

                {enrollment.status === 'Cancelled' ? (
                  <StatusDot
                    tone="danger"
                    label="Đã hủy"
                    className="shrink-0 whitespace-nowrap"
                    textClassName="text-status-danger"
                  />
                ) : enrollment.hasStarted ? (
                  <StatusDot
                    tone="success"
                    label="Đang học"
                    className="shrink-0 whitespace-nowrap"
                    textClassName="text-status-success"
                  />
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setEnrollmentToCancel(enrollment)}
                  >
                    HỦY ĐĂNG KÝ
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <ConfirmDestructiveModal
        open={Boolean(enrollmentToCancel)}
        title={`Hủy đăng ký lớp ${enrollmentToCancel?.className ?? ''}?`}
        description="Khi xác nhận hủy, chỗ học của bạn sẽ được mở lại cho học viên khác và toàn bộ các buổi học sắp tới của lớp này sẽ bị xóa khỏi lịch cá nhân."
        warningNote="Lưu ý chính sách (BR-5): Học viên tự hủy trước ngày khai giảng sẽ KHÔNG ĐƯỢC HOÀN TIỀN. Bạn chỉ được hoàn tiền khi trung tâm hủy lớp."
        confirmLabel="XÁC NHẬN HỦY (KHÔNG HOÀN TIỀN)"
        onConfirm={handleConfirmCancelEnrollment}
        onCancel={() => setEnrollmentToCancel(null)}
      />
    </MemberPortalLayout>
  )
}
