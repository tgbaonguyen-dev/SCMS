import { useMemo, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import { ORDER_STATUS, type PaymentOrder } from '@/features/payments/types/payment.types'
import { WeekCalendar, type CalendarEntry } from '@/features/scheduling/components/WeekCalendar'
import type {
  MemberClassSession,
  MemberEnrollment,
} from '@/features/scheduling/types/scheduling.types'
import { BLOCKED_THEME } from '@/features/scheduling/utils/calendarEntries'
import { getSportTheme } from '@/features/scheduling/utils/sportTheme'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { addDaysIso, formatDateVn } from '@/utils/date'
import { formatMmSs } from '@/utils/format'

export interface MySchedulePageProps {
  initialTab?: 'week' | 'month' | 'list' | 'pending'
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

function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':')
  const h = Number(hStr ?? '6')
  const m = Number(mStr ?? '0')
  return Math.max(0, Math.min(24 * 60, h * 60 + m))
}

function getTodayVietnamIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}

function getMondayOfIsoDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number)
  const utc = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1))
  const day = utc.getUTCDay() // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day
  return addDaysIso(dateIso, diffToMonday)
}

function shiftYearMonth(baseYear: number, baseMonth: number, monthOffset: number): {
  year: number
  month: number
} {
  const total = baseYear * 12 + (baseMonth - 1) + monthOffset
  const year = Math.floor(total / 12)
  const month = ((total % 12) + 12) % 12 + 1
  return { year, month }
}

function buildMonthCalendarCells(year: number, month: number): Array<{
  iso: string
  dayNum: number
  inCurrentMonth: boolean
}> {
  const firstDayIso = `${year}-${String(month).padStart(2, '0')}-01`
  const firstMondayIso = getMondayOfIsoDate(firstDayIso)
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const lastDayIso = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`
  const lastUtcDay = new Date(Date.UTC(year, month - 1, daysInMonth)).getUTCDay()
  const trailingDays = lastUtcDay === 0 ? 0 : 7 - lastUtcDay
  const endGridIso = addDaysIso(lastDayIso, trailingDays)

  const cells: Array<{ iso: string; dayNum: number; inCurrentMonth: boolean }> = []
  let cursor = firstMondayIso
  while (cursor <= endGridIso && cells.length < 42) {
    cells.push({
      iso: cursor,
      dayNum: Number(cursor.slice(8, 10)),
      inCurrentMonth: Number(cursor.slice(5, 7)) === month,
    })
    cursor = addDaysIso(cursor, 1)
  }
  return cells
}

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
          <span className="whitespace-nowrap font-mono text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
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

  const [viewMode, setViewMode] = useState<'week' | 'month' | 'list' | 'pending'>(initialTab)
  const [weekOffset, setWeekOffset] = useState(0)
  const [monthOffset, setMonthOffset] = useState(0)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [enrollmentToCancel, setEnrollmentToCancel] = useState<MemberEnrollment | null>(null)

  const todayVnIso = useMemo(() => getTodayVietnamIso(), [])
  const currentMondayIso = useMemo(() => getMondayOfIsoDate(todayVnIso), [todayVnIso])
  const todayYear = Number(todayVnIso.slice(0, 4))
  const todayMonth = Number(todayVnIso.slice(5, 7))

  const pendingOrders = useMemo(
    () => orders.filter((item) => item.status === ORDER_STATUS.Pending),
    [orders],
  )
  const pendingCancelledChoice = cancelledChoices.find((item) => item.status === 'PendingChoice')

  const weekStartIso = addDaysIso(currentMondayIso, weekOffset * 7)
  const weekEndIso = addDaysIso(weekStartIso, 6)

  const displayedMonth = useMemo(
    () => shiftYearMonth(todayYear, todayMonth, monthOffset),
    [todayYear, todayMonth, monthOffset],
  )
  const monthCells = useMemo(
    () => buildMonthCalendarCells(displayedMonth.year, displayedMonth.month),
    [displayedMonth.year, displayedMonth.month],
  )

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
              : `Coach ${session.coachName}`
        return {
          key: session.id,
          dateIso: session.dateIso,
          startMinutes: parseTimeToMinutes(session.startTime),
          endMinutes: parseTimeToMinutes(session.endTime),
          title: session.className,
          meta: `${session.startTime} · ${session.roomName}`,
          note,
          theme: isCancelled ? BLOCKED_THEME : getSportTheme(session.sportName),
          cancelled: isCancelled,
          selected: selectedSessionId === session.id,
          label: [
            `${session.startTime}–${session.endTime}`,
            session.className,
            session.roomName,
            session.coachName,
            isCancelled ? 'Đã hủy' : isCompleted ? 'Đã hoàn thành' : undefined,
          ]
            .filter(Boolean)
            .join(' · '),
          onSelect: () => setSelectedSessionId(session.id),
        }
      }),
    [weekSessions, selectedSessionId],
  )

  const allSortedSessions = useMemo(
    () =>
      [...sessions].sort((a, b) =>
        `${a.dateIso}${a.startTime}`.localeCompare(`${b.dateIso}${b.startTime}`),
      ),
    [sessions],
  )

  const sessionsByDate = useMemo(() => {
    const map = new Map<string, MemberClassSession[]>()
    for (const s of allSortedSessions) {
      const list = map.get(s.dateIso) ?? []
      list.push(s)
      map.set(s.dateIso, list)
    }
    return map
  }, [allSortedSessions])

  const selectedSession: MemberClassSession | undefined = selectedSessionId
    ? sessions.find((s) => s.id === selectedSessionId)
    : undefined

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
      description: 'Các buổi học sắp tới đã được gỡ khỏi lịch của bạn (không hoàn tiền).',
    })
    setEnrollmentToCancel(null)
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
          description={`Đã thanh toán ${formatVnd(pendingCancelledChoice.paidAmountVnd)} · Còn ${pendingCancelledChoice.daysLeftToChoose} ngày để chọn Hoàn tiền 100% hoặc Chuyển lớp.`}
          actionLabel="CHỌN PHƯƠNG ÁN NGAY"
          onAction={() =>
            onNavigate(ROUTES.MEMBER.CANCELLED_CHOICE, { noticeId: pendingCancelledChoice.id })
          }
        />
      ) : null}

      {/* Top Control Bar (Figma 150:66) */}
      <section className="flex flex-col justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-4 py-3 backdrop-blur-md lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'week' ? (
            <>
              <button
                type="button"
                onClick={() => setWeekOffset((prev) => prev - 1)}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tuần trước
              </button>
              <span className="whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                Tuần {weekStartIso.slice(8, 10)}/{weekStartIso.slice(5, 7)} –{' '}
                {weekEndIso.slice(8, 10)}/{weekEndIso.slice(5, 7)}/{weekEndIso.slice(0, 4)}
              </span>
              <button
                type="button"
                onClick={() => setWeekOffset((prev) => prev + 1)}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tuần sau
              </button>
              {weekOffset !== 0 ? (
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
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
                onClick={() => setMonthOffset((prev) => prev - 1)}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tháng trước
              </button>
              <span className="whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-primary">
                Tháng {String(displayedMonth.month).padStart(2, '0')}/{displayedMonth.year}
              </span>
              <button
                type="button"
                onClick={() => setMonthOffset((prev) => prev + 1)}
                className="cursor-pointer whitespace-nowrap rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 py-2 font-sans text-[12px] font-semibold text-text-primary transition-colors hover:border-brand-orange/60"
              >
                Tháng sau
              </button>
              {monthOffset !== 0 ? (
                <button
                  type="button"
                  onClick={() => setMonthOffset(0)}
                  className="cursor-pointer whitespace-nowrap font-sans text-[12px] font-medium text-brand-orange hover:underline"
                >
                  Về tháng hiện tại
                </button>
              ) : null}
            </>
          ) : (
            <span className="whitespace-nowrap font-sans text-[13px] font-semibold tabular-nums text-text-secondary">
              {viewMode === 'list'
                ? `Toàn bộ lịch học (${allSortedSessions.length} buổi)`
                : `Đơn đang chờ thanh toán (${pendingOrders.length})`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            Đơn chờ thanh toán ({pendingOrders.length})
          </button>
        </div>
      </section>

      {/* Main Tab Area */}
      {viewMode === 'pending' ? (
        <section className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
                Đơn chờ thanh toán ({pendingOrders.length})
              </h2>
              <p className="mt-0.5 font-sans text-[13px] text-text-secondary">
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
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-7 text-center">
              <p className="font-sans text-[14px] text-text-secondary">
                Bạn không có đơn nào đang chờ thanh toán.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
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
        /* 7-COLUMN MONTH CALENDAR GRID */
        <section className="flex flex-col gap-3">
          <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
            <div className="min-w-[780px]">
              <div className="grid grid-cols-7 border-b border-white/[0.07] bg-[#121318]/90">
                {WEEK_DAYS.map((day) => (
                  <div
                    key={day.dayOfWeek}
                    className="flex h-[40px] items-center justify-center border-l border-white/[0.06] font-sans text-[12px] font-semibold text-[#c2c7d1] first:border-l-0"
                  >
                    {day.label}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {monthCells.map((cell) => {
                  const daySessions = sessionsByDate.get(cell.iso) ?? []
                  const isToday = cell.iso === todayVnIso
                  return (
                    <div
                      key={cell.iso}
                      className={`min-h-[112px] border-t border-l border-white/[0.06] p-2 first:border-l-0 ${
                        !cell.inCurrentMonth ? 'bg-black/25 opacity-55' : ''
                      } ${isToday ? 'bg-[rgba(255,122,0,0.06)]' : ''}`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span
                          className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1 font-sans text-[11px] font-semibold tabular-nums ${
                            isToday
                              ? 'bg-brand-orange text-[#0a0a0a]'
                              : cell.inCurrentMonth
                                ? 'text-text-primary'
                                : 'text-text-muted'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {daySessions.length > 0 && (
                          <span className="font-sans text-[10px] text-text-muted">
                            {daySessions.length} buổi
                          </span>
                        )}
                      </div>

                      <div className="flex flex-col gap-1">
                        {daySessions.map((session) => {
                          const theme = getSportTheme(session.sportName)
                          const isCancelled = session.status === 'Cancelled'
                          const isSelected = selectedSession?.id === session.id
                          return (
                            <button
                              key={session.id}
                              type="button"
                              onClick={() => setSelectedSessionId(session.id)}
                              className={`cursor-pointer truncate rounded-md border px-1.5 py-1 text-left font-sans text-[11px] transition-colors ${
                                isCancelled
                                  ? 'border-status-danger/40 bg-status-danger/10 text-status-danger line-through opacity-80'
                                  : `${theme.bg} text-[#f7f7fa]`
                              } ${
                                isSelected
                                  ? 'border-brand-orange ring-1 ring-brand-orange'
                                  : 'border-white/[0.1] hover:border-white/[0.3]'
                              }`}
                              title={`${session.startTime}–${session.endTime} · ${session.className}${isCancelled ? ' (Đã hủy)' : ''}`}
                            >
                              <span
                                className="mr-1 inline-block h-[6px] w-[6px] rounded-full align-middle"
                                style={{
                                  backgroundColor: isCancelled ? '#ef4444' : theme.dotColor,
                                }}
                              />
                              {session.startTime} {session.className.split('—')[0]?.trim()}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>
      ) : viewMode === 'list' ? (
        <section className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md">
          <h2 className="font-display text-[18px] font-semibold tracking-[-0.01em] text-text-primary">
            Danh sách các buổi học ({allSortedSessions.length} buổi)
          </h2>

          {allSortedSessions.length === 0 ? (
            <p className="font-sans text-[14px] text-text-secondary">
              Chưa có buổi học nào trong lịch. Hãy khám phá danh sách lớp đang mở để đăng ký.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-white/[0.06]">
              {allSortedSessions.map((session) => {
                const theme = getSportTheme(session.sportName)
                const isSelected = selectedSession?.id === session.id
                const isCancelled = session.status === 'Cancelled'
                return (
                  <button
                    key={session.id}
                    type="button"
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
                          {session.className} · Buổi {session.sessionNumber}/{session.totalSessions}
                        </p>
                        <p className="font-sans text-[12px] tabular-nums text-text-secondary">
                          {formatDateVn(session.dateIso)} · {session.startTime}–{session.endTime} ·{' '}
                          {session.roomName} · Coach {session.coachName}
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

      {/* Enrolled Classes List with Cancel Option (UC28, BR-5) */}
      <section className="flex flex-col gap-3.5 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-[16px] font-semibold tracking-[-0.01em] text-text-primary">
            Lớp học đã đăng ký ({enrollments.filter((e) => e.status === 'Enrolled').length})
          </h2>
          <span className="whitespace-nowrap font-sans text-[12px] text-text-muted">
            Hủy trước khai giảng · Không hoàn tiền
          </span>
        </div>

        <div className="flex flex-col gap-2.5">
          {enrollments.map((enrollment) => (
            <div
              key={enrollment.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="font-sans text-[14px] font-semibold text-text-primary">
                  {enrollment.className}
                </p>
                <p className="font-sans text-[12px] text-text-secondary">
                  {enrollment.scheduleRuleLabel} · {enrollment.roomName} · Khai giảng{' '}
                  <span className="whitespace-nowrap tabular-nums">
                    {formatDateVn(enrollment.startDateIso)}
                  </span>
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
                <div className="shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setEnrollmentToCancel(enrollment)}
                  >
                    HỦY ĐĂNG KÝ
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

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
                {selectedSession.sportName} · Buổi {selectedSession.sessionNumber}/
                {selectedSession.totalSessions}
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
                <dt className="text-[11px] text-text-muted">Ngày &amp; giờ</dt>
                <dd className="mt-0.5 whitespace-nowrap font-medium tabular-nums text-text-primary">
                  {formatDateVn(selectedSession.dateIso)} · {selectedSession.startTime}–
                  {selectedSession.endTime}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-text-muted">Phòng tập</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {selectedSession.roomName}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-text-muted">Huấn luyện viên</dt>
                <dd className="mt-0.5 font-medium text-text-primary">
                  {selectedSession.coachName}
                  {selectedSession.isSubstituteCoach ? ' (Dạy thay)' : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-text-muted">Trạng thái điểm danh</dt>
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
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  const classId = selectedSession.classId
                  setSelectedSessionId(null)
                  onNavigate(ROUTES.PUBLIC.CLASS_DETAIL, { classId })
                }}
              >
                Xem chi tiết lớp
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  const classId = selectedSession.classId
                  setSelectedSessionId(null)
                  onNavigate(ROUTES.MEMBER.MY_CLASSES, { classId })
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
        warningNote="Lưu ý chính sách: Học viên tự hủy trước ngày khai giảng sẽ KHÔNG ĐƯỢC HOÀN TIỀN. Bạn chỉ được hoàn tiền khi trung tâm hủy lớp."
        confirmLabel="XÁC NHẬN HỦY (KHÔNG HOÀN TIỀN)"
        onConfirm={handleConfirmCancelEnrollment}
        onCancel={() => setEnrollmentToCancel(null)}
      />
    </MemberPortalLayout>
  )
}
