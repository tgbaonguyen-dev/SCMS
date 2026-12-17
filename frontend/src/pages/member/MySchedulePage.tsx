import { PaginatedRows } from '@/components/management/PaginatedRows'
import { HolidayNotice } from '@/features/scheduling/components/HolidayNotice'
import { useMemo, useRef, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS, type PaymentOrder } from '@/features/payments/types/payment.types'
import { MonthCalendar } from '@/features/scheduling/components/MonthCalendar'
import { WeekCalendar, type CalendarEntry } from '@/features/scheduling/components/WeekCalendar'
import type {
  MemberClassSession,
  MemberEnrollment,
} from '@/features/scheduling/types/scheduling.types'
import { BLOCKED_THEME } from '@/features/scheduling/utils/calendarEntries'
import {
  cancelRefundPolicy,
  describeCancelOutcome,
  type CancelOutcome,
} from '@/features/scheduling/utils/enrollmentCancelPolicy'
import { getSportTheme } from '@/features/scheduling/utils/sportTheme'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import {
  addDaysIso,
  addMonthsIso,
  formatDateVn,
  formatWeekdayVn,
  startOfWeekIso,
  timeToMinutes,
  todayIsoVn,
} from '@/utils/date'
import { formatCoachLabel, formatMmSs } from '@/utils/format'

export type MemberScheduleViewMode = 'day' | 'week' | 'month' | 'list' | 'pending'

export interface MySchedulePageProps {
  initialClassId?: string
  initialTab?: MemberScheduleViewMode
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const DAY_SHIFTS = [
  {
    id: 'morning',
    name: 'Ca sáng',
    range: '05:30–12:00',
    matches: (minutes: number) => minutes < 12 * 60,
  },
  {
    id: 'afternoon',
    name: 'Ca chiều',
    range: '12:00–17:30',
    matches: (minutes: number) => minutes >= 12 * 60 && minutes < 17 * 60 + 30,
  },
  {
    id: 'evening',
    name: 'Ca tối',
    range: '17:30–22:00',
    matches: (minutes: number) => minutes >= 17 * 60 + 30,
  },
] as const

const SHORT_WEEKDAYS_VN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const

interface PendingOrderRowProps {
  order: PaymentOrder
  onPay: (orderId: string) => void
  onCancel: (orderId: string) => void
}

function PendingOrderRow({ order, onPay, onCancel }: PendingOrderRowProps) {
  const { secondsLeft, isExpired } = useOrderCountdown(order.expiresAtMs, true)

  return (
    <div className="flex flex-col justify-between gap-4 rounded-lg border border-brand-orange/35 bg-[#121318]/90 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-col gap-[4px]">
        <div className="flex flex-wrap items-center gap-[10px]">
          <span className="whitespace-nowrap font-sans text-xs font-semibold tracking-[0.48px] tabular-nums text-brand-orange uppercase">
            {order.orderCode}
          </span>
          <StatusDot
            tone={isExpired ? 'danger' : 'warning'}
            label={isExpired ? 'Đã hết hạn' : `Còn ${formatMmSs(secondsLeft)}`}
            className="whitespace-nowrap tabular-nums"
            textClassName={isExpired ? 'text-status-danger' : 'text-brand-orange'}
          />
        </div>
        <p className="font-display text-[18px] font-bold text-text-primary">{order.itemName}</p>
        <p className="font-sans text-[13px] text-text-secondary">
          {order.itemSubtitle} · Số tiền:{' '}
          <span className="whitespace-nowrap font-semibold tabular-nums text-text-primary">
            {formatVnd(order.amountVnd)}
          </span>
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-[10px]">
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
 * Screen: M07 · Lịch học của tôi (Tuần / Tháng / Danh sách / Đơn chờ thanh toán & Hủy đăng ký)
 * UC28, UC29 | Figma: 04 · Role — Member (150:30)
 */
export function MySchedulePage({
  initialClassId,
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
    scheduleStatus,
    portalReadStatus,
    isLoadingPortalData,
    refreshPortalData,
  } = useMemberPortal()
  const { showToast } = useToast()

  const [filterClass, setFilterClass] = useState(initialClassId ?? '')
  const [viewMode, setViewMode] = useState<MemberScheduleViewMode>(initialTab)
  const [selectedDateIso, setSelectedDateIso] = useState(() => todayIsoVn())
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [enrollmentToCancel, setEnrollmentToCancel] = useState<MemberEnrollment | null>(null)
  // Results of cancellations made in this visit, shown with the status the server returned.
  // A cancelled enrollment leaves the reloaded schedule, so this is the only place its result stays visible.
  const [cancelOutcomes, setCancelOutcomes] = useState<
    Array<CancelOutcome & { enrollmentId: string; className: string }>
  >([])
  const cancelInFlight = useRef(false)
  const [cancelBusy, setCancelBusy] = useState(false)

  const todayVnIso = useMemo(() => todayIsoVn(), [])
  const currentMondayIso = useMemo(() => startOfWeekIso(todayVnIso), [todayVnIso])

  const pendingOrders = useMemo(
    () => orders.filter((item) => item.status === ORDER_STATUS.Pending),
    [orders],
  )
  const pendingCancelledChoice = cancelledChoices.find((item) => item.status === 'PendingChoice')

  const weekStartIso = startOfWeekIso(selectedDateIso)
  const weekEndIso = addDaysIso(weekStartIso, 6)
  const isCurrentWeek = weekStartIso === currentMondayIso

  const monthIso = selectedDateIso
  const isCurrentMonth = monthIso.slice(0, 7) === todayVnIso.slice(0, 7)

  const weekSessions = useMemo(
    () =>
      sessions.filter(
        (s) => s.dateIso >= weekStartIso && s.dateIso <= weekEndIso,
      ),
    [sessions, weekEndIso, weekStartIso],
  )

  const weekCalendarEntries = useMemo<CalendarEntry[]>(
    () =>
      weekSessions.map((session) => {
        const isCancelled = session.status === 'Cancelled'
        const isCompleted = session.status === 'Completed'
        const note = isCancelled
          ? 'Đã hủy'
          : isCompleted
            ? 'Đã hoàn thành'
            : session.isSubstituteCoach
              ? `HLV dạy thay · ${session.coachName}`
              : formatCoachLabel(session.coachName)
        return {
          key: session.id,
          dateIso: session.dateIso,
          startMinutes: timeToMinutes(session.startTime) ?? 0,
          endMinutes: timeToMinutes(session.endTime) ?? 0,
          title: session.className,
          meta: `${session.startTime} · ${session.roomName}`,
          note,
          theme: isCancelled ? BLOCKED_THEME : getSportTheme(session.sportName),
          cancelled: isCancelled,
          label: [
            `${session.startTime}–${session.endTime}`,
            session.className,
            session.roomName,
            session.coachName,
            isCancelled ? 'Đã hủy' : isCompleted ? 'Đã hoàn thành' : undefined,
          ]
            .filter(Boolean)
            .join(' · '),
        }
      }),
    [weekSessions],
  )

  const allSortedSessions = useMemo(
    () =>
      [...sessions].sort((a, b) =>
        `${a.dateIso}${a.startTime}`.localeCompare(`${b.dateIso}${b.startTime}`),
      ),
    [sessions],
  )

  const daySessions = useMemo(
    () => allSortedSessions.filter((session) => session.dateIso === selectedDateIso),
    [allSortedSessions, selectedDateIso],
  )

  const dayStripWeekStartIso = useMemo(
    () => startOfWeekIso(selectedDateIso),
    [selectedDateIso],
  )

  const dayStripDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const iso = addDaysIso(dayStripWeekStartIso, index)
        const matching = allSortedSessions.filter((session) => session.dateIso === iso)
        return {
          iso,
          shortWeekday: SHORT_WEEKDAYS_VN[index] ?? '',
          dayNum: iso.slice(8, 10),
          monthNum: iso.slice(5, 7),
          isToday: iso === todayVnIso,
          isSelected: iso === selectedDateIso,
          sessions: matching,
        }
      }),
    [allSortedSessions, dayStripWeekStartIso, selectedDateIso, todayVnIso],
  )

  const dayShiftGroups = useMemo(
    () =>
      DAY_SHIFTS.map((shift) => ({
        shift,
        sessions: daySessions.filter((session) =>
          shift.matches(timeToMinutes(session.startTime) ?? 0),
        ),
      })),
    [daySessions],
  )

  const nextUpcomingSession = useMemo(
    () =>
      allSortedSessions.find(
        (session) => session.dateIso > selectedDateIso && session.status !== 'Cancelled',
      ),
    [allSortedSessions, selectedDateIso],
  )

  const upcoming = allSortedSessions.filter(s => !filterClass || s.classId === filterClass)
  const listRows = [
    ...upcoming.filter(s => s.dateIso >= todayVnIso),
    ...upcoming.filter(s => s.dateIso < todayVnIso).reverse(),
  ]
  const selectedSession: MemberClassSession | undefined = selectedSessionId
    ? sessions.find((s) => s.id === selectedSessionId)
    : undefined

  // A stale schedule after a failed refresh must never offer a second cancellation.
  const cancellableEnrollment = selectedSession
    ? enrollments.find(
        (item) =>
          item.id === selectedSession.enrollmentId &&
          item.status === 'Enrolled' &&
          !item.hasStarted &&
          !cancelOutcomes.some((outcome) => outcome.enrollmentId === item.id),
      )
    : undefined

  const handleCancelOrder = async (orderId: string) => {
    const res = await cancelPendingOrder(orderId)
    if (res.ok) {
      showToast({
        variant: 'info',
        title: 'Đã hủy đơn chờ thanh toán',
        description: 'Đơn đã được hủy thành công.',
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
    if (!enrollmentToCancel || cancelInFlight.current) return
    const target = enrollmentToCancel
    cancelInFlight.current = true
    setCancelBusy(true)
    try {
      const res = await cancelPaidEnrollment(target.id)
      // The sign-in changed while the request was open: this page belongs to a member who is gone, say nothing.
      if (res.signInChanged) return
      if (!res.ok) {
        showToast({
          variant: 'error',
          title: 'Không thể hủy đăng ký',
          description: res.error ?? 'Lớp đã khai giảng nên không thể hủy đăng ký.',
        })
        return
      }
      // Use the status the server returned (AWAITING_REFUND or CANCELLED); never assume the refund outcome.
      const outcome = describeCancelOutcome(res.data?.status ?? '', target.className)
      setCancelOutcomes((prev) => [
        { ...outcome, enrollmentId: target.id, className: target.className },
        ...prev.filter((item) => item.enrollmentId !== target.id),
      ])
      showToast({
        variant: outcome.status === 'AWAITING_REFUND' ? 'success' : 'info',
        title: outcome.title,
        description: res.data?.scheduleRefreshed === false
          ? `${outcome.description} Chưa làm mới được lịch học, hãy chọn "Thử lại" khi có lỗi tải dữ liệu.`
          : outcome.description,
      })
    } finally {
      cancelInFlight.current = false
      setCancelBusy(false)
      setEnrollmentToCancel(null)
    }
  }

  // A failed read is never shown as an empty schedule. Data that did load stays on screen next to the warning.
  const failedReads = [
    portalReadStatus.schedule === 'error' ? 'lịch học' : null,
    portalReadStatus.orders === 'error' ? 'đơn chờ thanh toán' : null,
    portalReadStatus.dashboard === 'error' ? 'thông báo lớp bị hủy' : null,
  ].filter((item): item is string => item !== null)
  const hasScheduleData = sessions.length > 0 || enrollments.length > 0 || orders.length > 0
  const staleAfterCancel = scheduleStatus === 'error' && cancelOutcomes.length > 0
  const readErrorPanel =
    failedReads.length > 0 ? (
      <LoadErrorState
        title={staleAfterCancel ? 'Chưa làm mới được lịch học' : `Chưa tải được ${failedReads.join(', ')}`}
        message={
          staleAfterCancel
            ? 'Yêu cầu hủy đăng ký đã được máy chủ ghi nhận, bạn không cần hủy lại. Lịch bên dưới có thể chưa phản ánh đầy đủ.'
            : hasScheduleData
              ? 'Dữ liệu bên dưới có thể chưa phải bản mới nhất. Thử lại chỉ tải lại dữ liệu, không thực hiện thao tác nào.'
              : 'Không tải được dữ liệu từ máy chủ nên chưa thể hiển thị. Thử lại chỉ tải lại dữ liệu, không thực hiện thao tác nào.'
        }
        isRetrying={isLoadingPortalData}
        onRetry={() => void refreshPortalData()}
      />
    ) : null

  if (!hasScheduleData && portalReadStatus.schedule !== 'ready') {
    return (
      <MemberPortalLayout
        activeNav="schedule"
        title="Lịch Học Của Tôi"
        subtitle=""
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {portalReadStatus.schedule === 'error' ? (
          readErrorPanel
        ) : (
          <p role="status" className="font-sans text-[14px] text-text-secondary">
            Đang tải lịch học...
          </p>
        )}
      </MemberPortalLayout>
    )
  }

  return (
    <MemberPortalLayout
      activeNav="schedule"
      title="Lịch Học Của Tôi"
      subtitle=""
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {/* Cancelled Class Action Banner (UC33) */}
      {pendingCancelledChoice ? (
        <InlineBanner
          variant="warning"
          title={`Lớp ${pendingCancelledChoice.className} đã bị trung tâm hủy — Cần chọn phương án`}
          description={`${
            pendingCancelledChoice.paidAmountVnd !== null
              ? `Đã thanh toán ${formatVnd(pendingCancelledChoice.paidAmountVnd)} · `
              : ''
          }${
            pendingCancelledChoice.daysLeftToChoose !== null
              ? `Còn ${pendingCancelledChoice.daysLeftToChoose} ngày để chọn`
              : 'Hãy chọn'
          } Hoàn tiền hoặc Chuyển lớp.`}
          actionLabel="CHỌN PHƯƠNG ÁN NGAY"
          onAction={() =>
            onNavigate(ROUTES.MEMBER.CANCELLED_CHOICE, { noticeId: pendingCancelledChoice.id })
          }
        />
      ) : null}

      {readErrorPanel}

      {/* Top Control Bar (Figma 150:66) */}
      <section className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-4 py-3 backdrop-blur-md lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'day' ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysIso(prev, -1))}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Ngày trước
              </button>
              <span className="inline-flex items-center gap-2 whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                <span>
                  {formatWeekdayVn(selectedDateIso)}, {formatDateVn(selectedDateIso)}
                </span>
                {selectedDateIso === todayVnIso ? (
                  <span className="rounded bg-brand-orange/15 px-2 py-0.5 font-sans text-xs font-semibold text-brand-orange">
                    Hôm nay
                  </span>
                ) : null}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysIso(prev, 1))}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Ngày sau
              </button>
              {selectedDateIso !== todayVnIso ? (
                <button
                  type="button"
                  onClick={() => setSelectedDateIso(todayVnIso)}
                  className="cursor-pointer whitespace-nowrap font-sans text-[12px] font-medium text-brand-orange hover:underline"
                >
                  Về hôm nay
                </button>
              ) : null}
            </>
          ) : viewMode === 'week' ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysIso(prev, -7))}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tuần trước
              </button>
              <span className="whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                Tuần {formatDateVn(weekStartIso)} – {formatDateVn(weekEndIso)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addDaysIso(prev, 7))}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tuần sau
              </button>
              {!isCurrentWeek ? (
                <button
                  type="button"
                  onClick={() => setSelectedDateIso(todayVnIso)}
                  className="cursor-pointer whitespace-nowrap font-sans text-[12px] font-medium text-brand-orange hover:underline"
                >
                  Về tuần hiện tại
                </button>
              ) : null}
            </>
          ) : viewMode === 'month' ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addMonthsIso(prev, -1))}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tháng trước
              </button>
              <span className="whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                Tháng {monthIso.slice(5, 7)}/{monthIso.slice(0, 4)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDateIso((prev) => addMonthsIso(prev, 1))}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tháng sau
              </button>
              {!isCurrentMonth ? (
                <button
                  type="button"
                  onClick={() => setSelectedDateIso(todayVnIso)}
                  className="cursor-pointer whitespace-nowrap font-sans text-[12px] font-medium text-brand-orange hover:underline"
                >
                  Về tháng hiện tại
                </button>
              ) : null}
            </>
          ) : viewMode === 'list' ? (
            <span className="whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-secondary">
              Toàn bộ lịch học ({allSortedSessions.length} buổi)
            </span>
          ) : (
            <h2 className="text-sm font-semibold text-text-secondary">Đơn chờ thanh toán</h2>
          )}
          {(viewMode === 'day' || viewMode === 'week' || viewMode === 'month') && (
            <div className="w-[144px]">
              <DatePicker
                aria-label="Chọn ngày xem lịch"
                data-testid="member-day-picker"
                required
                value={selectedDateIso}
                onValueChange={(nextIso) => {
                  if (nextIso) setSelectedDateIso(nextIso)
                }}
                className="h-[34px] rounded-lg border-white/[0.09] bg-[#0b0d12] px-3 py-1.5 text-[12px]"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'day'
                ? 'border-brand-orange bg-brand-orange text-text-inverse'
                : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:text-text-primary'
            }`}
          >
            Ngày
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'week'
                ? 'border-brand-orange bg-brand-orange text-text-inverse'
                : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:text-text-primary'
            }`}
          >
            Tuần
          </button>
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'month'
                ? 'border-brand-orange bg-brand-orange text-text-inverse'
                : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:text-text-primary'
            }`}
          >
            Tháng
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'list'
                ? 'border-brand-orange bg-brand-orange text-text-inverse'
                : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:text-text-primary'
            }`}
          >
            Danh sách
          </button>
          <button
            type="button"
            onClick={() => setViewMode('pending')}
            className={`cursor-pointer whitespace-nowrap rounded-lg border px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              viewMode === 'pending'
                ? 'border-brand-orange bg-brand-orange text-text-inverse'
                : 'border-white/[0.09] bg-[#0b0d12] text-text-primary hover:border-brand-orange/60'
            }`}
          >
            Đơn chờ thanh toán{pendingOrders.length > 0 && ` (${pendingOrders.length})`}
          </button>
        </div>
      </section>

      {/* Main Tab Area */}
      {viewMode === 'day' && <HolidayNotice from={selectedDateIso} to={selectedDateIso} />}
      {viewMode === 'week' && <HolidayNotice from={weekStartIso} to={weekEndIso} />}
      {viewMode === 'month' && <HolidayNotice from={monthIso.slice(0, 7) + '-01'} to={monthIso.slice(0, 7) + '-31'} />}
      {viewMode === 'day' ? (
        <section
          data-testid="member-day-schedule"
          aria-label="Lịch học theo ngày"
          className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/92 p-4 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md sm:p-5"
        >
          {/* Quick 7-day selector within the active week */}
          <div
            role="group"
            aria-label="Chọn nhanh ngày trong tuần"
            className="grid grid-cols-7 gap-1.5 sm:gap-2"
          >
            {dayStripDays.map((day) => (
              <button
                key={day.iso}
                type="button"
                aria-pressed={day.isSelected}
                onClick={() => setSelectedDateIso(day.iso)}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-2 transition-colors sm:py-2.5 ${
                  day.isSelected
                    ? 'border-brand-orange bg-brand-orange text-text-inverse'
                    : day.isToday
                      ? 'border-brand-orange/45 bg-brand-orange/[0.06] text-text-primary hover:border-brand-orange'
                      : 'border-white/[0.07] bg-[#12131a]/80 text-text-secondary hover:border-white/[0.18] hover:text-text-primary'
                }`}
              >
                <span
                  className={`font-sans text-xs font-semibold uppercase tracking-[0.06em] ${
                    day.isSelected
                      ? 'text-text-inverse'
                      : day.isToday
                        ? 'text-brand-orange'
                        : 'text-text-muted'
                  }`}
                >
                  {day.shortWeekday}
                </span>
                <span className="font-display text-[14px] font-bold tabular-nums sm:text-[15px]">
                  {day.dayNum}
                  <span className="hidden font-sans text-xs font-normal opacity-75 sm:inline">
                    /{day.monthNum}
                  </span>
                </span>
                <span aria-hidden="true" className="flex h-1.5 items-center justify-center gap-1">
                  {day.sessions.slice(0, 3).map((s) => (
                    <span
                      key={s.id}
                      className="size-1.5 rounded-full"
                      style={{
                        backgroundColor: day.isSelected
                          ? '#080808'
                          : s.status === 'Cancelled'
                            ? '#ef4444'
                            : getSportTheme(s.sportName).dotColor,
                      }}
                    />
                  ))}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3.5">
            <div>
              <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                {formatWeekdayVn(selectedDateIso)} · {formatDateVn(selectedDateIso)}
              </h2>
              <p className="mt-0.5 font-sans text-[12.5px] text-text-secondary">
                {daySessions.length > 0
                  ? `Có ${daySessions.length} buổi học trong ngày đã chọn.`
                  : 'Không có buổi học trong ngày này.'}
              </p>
            </div>
            <span className="whitespace-nowrap rounded-md border border-white/[0.08] bg-[#12131a] px-2.5 py-1 font-sans text-[12px] font-semibold tabular-nums text-text-secondary">
              {daySessions.length} buổi
            </span>
          </div>

          {daySessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 py-8 text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                Không có buổi học nào trong ngày {formatDateVn(selectedDateIso)}.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {nextUpcomingSession ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSelectedDateIso(nextUpcomingSession.dateIso)}
                  >
                    Tới buổi tiếp theo ({formatDateVn(nextUpcomingSession.dateIso)})
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setViewMode('week')}
                >
                  Xem lịch tuần
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
                >
                  Khám phá lớp đang mở
                </Button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-white/[0.07] bg-[#111218]/65 divide-y divide-white/[0.06]">
              {dayShiftGroups.map(({ shift, sessions: shiftSessions }) => (
                <div
                  key={shift.id}
                  className="grid grid-cols-1 sm:grid-cols-[128px_minmax(0,1fr)]"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.05] bg-[#12131a]/80 px-3.5 py-2.5 sm:flex-col sm:items-start sm:justify-start sm:border-b-0 sm:border-r sm:py-3.5">
                    <span className="font-sans text-[12.5px] font-semibold text-text-secondary">
                      {shift.name}
                    </span>
                    <span className="font-sans text-xs tabular-nums text-text-muted/75 sm:mt-0.5">
                      {shift.range}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2.5 p-3">
                    {shiftSessions.length === 0 ? (
                      <p className="py-1 font-sans text-[12.5px] text-text-muted">
                        Không có buổi học trong ca này.
                      </p>
                    ) : (
                      shiftSessions.map((session) => {
                        const theme = getSportTheme(session.sportName)
                        const isSelected = selectedSession?.id === session.id
                        const isCancelled = session.status === 'Cancelled'
                        const isCompleted = session.status === 'Completed'
                        return (
                          <button
                            key={session.id}
                            type="button"
                            data-testid={`member-day-session-${session.id}`}
                            onClick={() => setSelectedSessionId(session.id)}
                            className={`flex cursor-pointer flex-col justify-between gap-2.5 rounded-lg border px-3.5 py-3 text-left transition-colors sm:flex-row sm:items-center ${
                              isSelected
                                ? 'border-brand-orange bg-[#1c1a18]'
                                : 'border-white/[0.08] bg-[#151720] hover:border-white/[0.2] hover:bg-[#1b1e2a]'
                            } ${isCancelled ? 'opacity-65' : ''}`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                aria-hidden="true"
                                className="h-[38px] w-[4px] shrink-0 rounded-full"
                                style={{
                                  backgroundColor: isCancelled ? '#ef4444' : theme.dotColor,
                                }}
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="whitespace-nowrap font-sans text-[12px] font-semibold tabular-nums text-brand-orange">
                                    {session.startTime} – {session.endTime}
                                  </span>
                                  <span className="whitespace-nowrap font-sans text-xs tabular-nums text-text-muted">
                                    Buổi {session.sessionNumber}/{session.totalSessions}
                                  </span>
                                </div>
                                <p
                                  className={`mt-0.5 truncate font-sans text-[14px] font-semibold ${
                                    isCancelled
                                      ? 'text-text-muted line-through'
                                      : 'text-text-primary'
                                  }`}
                                >
                                  {session.className}
                                </p>
                                <p className="mt-0.5 font-sans text-[12px] text-text-secondary">
                                  {session.roomName} · {formatCoachLabel(session.coachName)}
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                              {isCancelled ? (
                                <span className="whitespace-nowrap rounded-md border border-status-danger/40 bg-status-danger/15 px-2 py-0.5 font-sans text-xs font-semibold text-status-danger">
                                  Đã hủy
                                </span>
                              ) : isCompleted ? (
                                <span className="whitespace-nowrap rounded-md border border-status-success/40 bg-status-success/15 px-2 py-0.5 font-sans text-xs font-semibold text-status-success">
                                  Đã hoàn thành
                                </span>
                              ) : session.isSubstituteCoach ? (
                                <span className="whitespace-nowrap rounded-md border border-brand-orange/40 bg-brand-orange/15 px-2 py-0.5 font-sans text-xs font-semibold text-brand-orange">
                                  HLV dạy thay
                                </span>
                              ) : (
                                <span className="whitespace-nowrap rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-sans text-xs font-medium text-text-secondary">
                                  Sắp diễn ra
                                </span>
                              )}
                              <span className="whitespace-nowrap font-sans text-[12px] font-medium text-text-muted">
                                {session.sportName}
                              </span>
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : viewMode === 'pending' ? (
        <section className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              {pendingOrders.length > 0 && (
                <p className="text-[13px] text-text-secondary">Vui lòng thanh toán trước khi hết thời gian đếm ngược.</p>
              )}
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
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-7 text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                Bạn không có đơn nào đang chờ thanh toán.
              </p>
            </div>
          ) : (
            <PaginatedRows rows={pendingOrders}>
              {(pageRows) => (
                <div className="flex flex-col gap-3">
                  {pageRows.map((order) => (
                    <PendingOrderRow
                      key={order.id}
                      order={order}
                      onPay={(orderId) => onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId })}
                      onCancel={handleCancelOrder}
                    />
                  ))}
                </div>
              )}
            </PaginatedRows>
          )}
        </section>
      ) : viewMode === 'month' ? (
        <section className="flex flex-col gap-3">
          <MonthCalendar
            label="Lịch tháng"
            monthIso={monthIso}
            todayIso={todayVnIso}
            entries={allSortedSessions.map((session) => ({
              key: session.id,
              dateIso: session.dateIso,
              startMinutes: timeToMinutes(session.startTime) ?? 0,
              endMinutes: timeToMinutes(session.endTime) ?? 0,
              title: session.className.split('—')[0]?.trim() ?? session.className,
              meta: session.roomName,
              theme: getSportTheme(session.sportName),
              cancelled: session.status === 'Cancelled',
              label: `${session.startTime}–${session.endTime} · ${session.className}${
                session.status === 'Cancelled' ? ' (Đã hủy)' : ''
              }`,
            }))}
          />
        </section>
      ) : viewMode === 'list' ? (
        <section data-testid="member-session-list" className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md">
          <h2 className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
            Danh sách các buổi học ({listRows.length} buổi)
          </h2>

          <select data-testid="member-class-filter" aria-label="Lọc lịch theo lớp" value={filterClass} className="w-full rounded border border-border-divider bg-bg-surface p-2"
            onChange={e => { setFilterClass(e.target.value); setSelectedSessionId(null) }}>
            <option value="">Tất cả lớp</option>
            {[...new Map(allSortedSessions.map(s => [s.classId, s.className]))].map(([id, name]) =>
              <option key={id} value={id}>{name}</option>)}
          </select>
          {listRows.length === 0 ? (
            <p className="font-sans text-[14px] text-text-secondary">
              Chưa có buổi học nào trong lịch. Hãy khám phá danh sách lớp đang mở để đăng ký.
            </p>
          ) : (
            <PaginatedRows key={filterClass} rows={listRows}>
              {(pageRows) => (
                <div className="flex flex-col divide-y divide-white/[0.06]">
                  {pageRows.map((session) => {
                    const theme = getSportTheme(session.sportName)
                    const isSelected = selectedSession?.id === session.id
                    const isCancelled = session.status === 'Cancelled'
                    return (
                      <button
                        key={session.id}
                        type="button"
                        data-testid={`member-session-${session.id}`}
                        onClick={() => setSelectedSessionId(session.id)}
                        className={`flex cursor-pointer flex-col justify-between gap-2 rounded-lg px-3 py-3.5 text-left transition-colors sm:flex-row sm:items-center ${
                          isSelected ? 'bg-brand-orange/[0.08]' : 'hover:bg-white/[0.03]'
                        } ${isCancelled ? 'opacity-70' : ''}`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="h-[34px] w-[4px] shrink-0 rounded-full"
                            style={{ backgroundColor: isCancelled ? '#ef4444' : theme.dotColor }}
                          />
                          <div>
                            <p
                              className={`font-sans text-[14px] font-semibold ${
                                isCancelled ? 'text-text-muted line-through' : 'text-text-primary'
                              }`}
                            >
                              {session.className} · Buổi {session.sessionNumber}
                            </p>
                            <p className="font-sans text-[12px] tabular-nums text-text-secondary">
                              {formatDateVn(session.dateIso)} · {session.startTime}–{session.endTime} ·{' '}
                              {session.roomName} · {formatCoachLabel(session.coachName)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {isCancelled ? (
                            <span className="whitespace-nowrap rounded-md border border-status-danger/40 bg-status-danger/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-status-danger">
                              Đã hủy
                            </span>
                          ) : session.isSubstituteCoach ? (
                            <span className="whitespace-nowrap rounded-md border border-brand-orange/40 bg-brand-orange/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-brand-orange">
                              HLV dạy thay
                            </span>
                          ) : null}
                          <span className="whitespace-nowrap font-sans text-[12px] font-medium text-text-muted">
                            {session.sportName}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </PaginatedRows>
          )}
        </section>
      ) : (
        /* 3-SHIFT WEEK BOARD — unified with Manager & Coach */
        <WeekCalendar
          weekStart={weekStartIso}
          todayIso={todayVnIso}
          entries={weekCalendarEntries}
          label="Lịch học tuần này"
        />
      )}

      {cancelOutcomes.length > 0 && (
        <ul aria-label="Kết quả hủy đăng ký" className="flex flex-col gap-2">
          {cancelOutcomes.map((item) => (
            <li
              key={item.enrollmentId}
              className="flex flex-col justify-between gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="font-sans text-[14px] font-semibold text-text-primary">{item.className}</p>
                <p className="font-sans text-[12px] text-text-secondary">{item.description}</p>
              </div>
              <StatusDot
                tone={item.tone === 'neutral' ? 'muted' : item.tone}
                label={item.label}
                className="shrink-0 whitespace-nowrap"
              />
            </li>
          ))}
        </ul>
      )}

      {selectedSession ? (
        <ManagementDialog
          compact
          title={selectedSession.className}
          onClose={() => setSelectedSessionId(null)}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-sans text-[12px] font-medium text-text-secondary">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      selectedSession.status === 'Cancelled'
                        ? '#ef4444'
                        : getSportTheme(selectedSession.sportName).dotColor,
                  }}
                />
                {selectedSession.sportName} · Buổi {selectedSession.sessionNumber}
              </span>
              <StatusDot
                tone={
                  selectedSession.status === 'Cancelled'
                    ? 'danger'
                    : selectedSession.status === 'Completed'
                      ? 'success'
                      : 'info'
                }
                label={
                  selectedSession.status === 'Cancelled'
                    ? 'Đã hủy'
                    : selectedSession.status === 'Completed'
                      ? 'Đã hoàn thành'
                      : 'Sắp diễn ra'
                }
                className="shrink-0 whitespace-nowrap"
                textClassName={
                  selectedSession.status === 'Cancelled'
                    ? 'text-status-danger'
                    : selectedSession.status === 'Completed'
                      ? 'text-status-success'
                      : 'text-text-secondary'
                }
              />
            </div>

            <dl className="grid grid-cols-2 gap-3.5 rounded-[8px] border border-white/[0.07] bg-white/[0.02] p-3.5 font-sans text-[13px]">
              <div>
                <dt className="text-xs text-text-muted">Ngày &amp; giờ</dt>
                <dd className="mt-0.5 whitespace-nowrap font-medium tabular-nums text-text-primary">
                  {formatDateVn(selectedSession.dateIso)} · {selectedSession.startTime}–
                  {selectedSession.endTime}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Phòng tập</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {selectedSession.roomName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Huấn luyện viên</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {selectedSession.coachName}
                  {selectedSession.isSubstituteCoach ? ' (Dạy thay)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Trạng thái điểm danh</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {selectedSession.status === 'Cancelled'
                    ? 'Buổi đã hủy'
                    : selectedSession.status === 'Completed'
                      ? 'Đã hoàn thành'
                      : 'Chưa diễn ra'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {cancellableEnrollment && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setSelectedSessionId(null)
                    setNow(Date.now())
                    setEnrollmentToCancel(cancellableEnrollment)
                  }}
                >
                  Hủy đăng ký lớp
                </Button>
              )}
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  const classId = selectedSession.classId
                  setSelectedSessionId(null)
                  onNavigate(ROUTES.MEMBER.MY_CLASS_DETAIL, { classId })
                }}
              >
                Lớp của tôi
              </Button>
            </div>
          </div>
        </ManagementDialog>
      ) : null}

      <ConfirmDestructiveModal
        open={Boolean(enrollmentToCancel)}
        title={`Hủy đăng ký lớp ${enrollmentToCancel?.className ?? ''}?`}
        description="Khi xác nhận hủy, chỗ học của bạn sẽ được mở lại cho học viên khác và toàn bộ các buổi học sắp tới của lớp này sẽ bị xóa khỏi lịch cá nhân."
        warningNote={enrollmentToCancel?.refundDeadline
          ? `Giá trị thanh toán được công nhận ${formatVnd(enrollmentToCancel.pricePaidVnd)}. Số tiền hoàn dự kiến ${formatVnd(Date.parse(enrollmentToCancel.refundDeadline) >= now ? enrollmentToCancel.pricePaidVnd : 0)}. ${cancelRefundPolicy(enrollmentToCancel.refundDeadline)}`
          : cancelRefundPolicy(null)}
        confirmLabel={cancelBusy ? 'ĐANG HỦY...' : 'XÁC NHẬN HỦY ĐĂNG KÝ'}
        busy={cancelBusy}
        onConfirm={handleConfirmCancelEnrollment}
        onCancel={() => setEnrollmentToCancel(null)}
      />
    </MemberPortalLayout>
  )
}
