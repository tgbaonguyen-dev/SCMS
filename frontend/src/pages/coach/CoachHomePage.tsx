import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  MapPin,
  RefreshCw,
  Sparkles,
  Users,
} from 'lucide-react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { PremiumDivider } from '@/components/ui/PremiumDivider'
import { CardGridSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { WeekCalendar, type CalendarEntry } from '@/features/scheduling/components/WeekCalendar'
import { BLOCKED_THEME } from '@/features/scheduling/utils/calendarEntries'
import { getSportTheme } from '@/features/scheduling/utils/sportTheme'
import {
  listStaffClassesWithDetailsApi,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import { useAuth } from '@/hooks/useAuth'
import { useRouteAccess } from '@/hooks/useRouteAccess'
import { cn } from '@/utils/cn'
import {
  addDaysIso,
  formatDateVn,
  formatTimeVn,
  startOfWeekIso,
  todayIsoVn,
} from '@/utils/date'

export interface CoachHomePageProps {
  coachName: string
  onNavigate: (path: string, state?: Record<string, string>) => void
}

function toVnDateIso(isoInstant?: string | null): string | null {
  if (!isoInstant) return null
  const ms = Date.parse(isoInstant)
  if (Number.isNaN(ms)) return null
  return todayIsoVn(new Date(ms))
}

function toVnMinutes(dateIso: string, isoInstant?: string | null): number | null {
  if (!isoInstant) return null
  const ms = Date.parse(isoInstant)
  const dayStartMs = Date.parse(`${dateIso}T00:00:00+07:00`)
  if (Number.isNaN(ms) || Number.isNaN(dayStartMs)) return null
  return Math.min(1440, Math.max(0, (ms - dayStartMs) / 60_000))
}

function formatClassStatusLabel(status?: string | null): { label: string; className: string } {
  const upper = (status ?? '').toUpperCase()
  switch (upper) {
    case 'IN_PROGRESS':
    case 'RUNNING':
      return {
        label: 'Đang diễn ra',
        className: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
      }
    case 'OPEN':
      return {
        label: 'Đang mở',
        className: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
      }
    case 'COMPLETED':
      return {
        label: 'Hoàn thành',
        className: 'border-white/[0.1] bg-white/[0.04] text-text-secondary',
      }
    case 'CANCELLED':
      return {
        label: 'Đã hủy',
        className: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
      }
    default:
      return {
        label: status || 'Hoạt động',
        className: 'border-white/[0.1] bg-white/[0.04] text-text-secondary',
      }
  }
}

function summarizeClassSchedule(cls: StaffClassDetailDto, todayIso: string): {
  roomSummary: string
  nextSessionLabel: string | null
  activeSessionCount: number
} {
  const activeSessions = cls.sessions.filter(
    (s) => (s.status ?? '').toUpperCase() !== 'CANCELLED',
  )
  const rooms = Array.from(
    new Set(activeSessions.map((s) => s.roomName).filter((r): r is string => Boolean(r))),
  )
  const roomSummary =
    rooms.length === 0
      ? 'Chưa xếp phòng'
      : rooms.length === 1
        ? rooms[0]
        : `${rooms[0]} (+${rooms.length - 1})`

  const sortedUpcoming = activeSessions
    .filter((s) => {
      const d = toVnDateIso(s.startsAt)
      return d !== null && d >= todayIso
    })
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))

  const next = sortedUpcoming[0]
  const nextDateIso = next ? toVnDateIso(next.startsAt) : null
  const nextSessionLabel =
    next && nextDateIso
      ? `${nextDateIso === todayIso ? 'Hôm nay' : formatDateVn(nextDateIso).slice(0, 5)} · ${formatTimeVn(next.startsAt)}–${formatTimeVn(next.endsAt)}`
      : null

  return {
    roomSummary,
    nextSessionLabel,
    activeSessionCount: activeSessions.length,
  }
}

export function CoachHomePage({ coachName, onNavigate }: CoachHomePageProps) {
  const { session } = useAuth()
  const routeAllowed = useRouteAccess()
  const { hasPermission } = usePortalPermissionCheck()
  const canViewReports = hasPermission('report.class')
  const todayIso = useMemo(() => todayIsoVn(), [])
  const currentWeekStart = useMemo(() => startOfWeekIso(todayIso), [todayIso])
  const currentWeekEnd = useMemo(() => addDaysIso(currentWeekStart, 6), [currentWeekStart])

  const [weekStart, setWeekStart] = useState<string>(currentWeekStart)
  const weekEnd = useMemo(() => addDaysIso(weekStart, 6), [weekStart])

  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const viewerCoachId = useMemo(() => {
    if (session?.user.role !== USER_ROLE.Coach) return undefined
    const parsed = Number(session.user.id)
    return Number.isFinite(parsed) ? parsed : undefined
  }, [session])

  const loadClasses = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const coachId =
          session?.user.role === USER_ROLE.Coach ? session.user.id : undefined
        const rawList = await listStaffClassesWithDetailsApi(coachId, signal)
        if (signal?.aborted) return
        const normalized = (Array.isArray(rawList) ? rawList : []).map((cls) => ({
          ...cls,
          sessions: Array.isArray(cls?.sessions) ? cls.sessions : [],
          roster: Array.isArray(cls?.roster) ? cls.roster : [],
        }))
        setClasses(normalized)
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Không thể tải danh sách lớp và lịch dạy lúc này.',
          )
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false)
        }
      }
    },
    [session],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadClasses(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadClasses])

  // Telemetry metrics computed from real assigned classes & sessions
  const telemetry = useMemo(() => {
    const activeClasses = classes.filter(
      (c) => (c.status ?? '').toUpperCase() !== 'CANCELLED',
    )
    let sessionsThisWeek = 0
    let sessionsToday = 0
    const uniqueMemberIds = new Set<number>()

    for (const cls of classes) {
      for (const r of cls.roster) {
        if ((r.status ?? '').toUpperCase() !== 'CANCELLED') {
          uniqueMemberIds.add(r.memberId)
        }
      }
      for (const ses of cls.sessions) {
        if ((ses.status ?? '').toUpperCase() === 'CANCELLED') continue
        if (viewerCoachId !== undefined && ses.coachId !== viewerCoachId) continue
        const dateIso = toVnDateIso(ses.startsAt)
        if (!dateIso) continue
        if (dateIso >= currentWeekStart && dateIso <= currentWeekEnd) {
          sessionsThisWeek += 1
        }
        if (dateIso === todayIso) {
          sessionsToday += 1
        }
      }
    }

    return {
      assignedClassCount: classes.length,
      activeClassCount: activeClasses.length,
      sessionsThisWeek,
      sessionsToday,
      totalStudents: uniqueMemberIds.size,
    }
  }, [classes, viewerCoachId, currentWeekStart, currentWeekEnd, todayIso])

  // Calendar entries for the currently viewed week
  const calendarEntries = useMemo<CalendarEntry[]>(() => {
    const entries: CalendarEntry[] = []
    for (const cls of classes) {
      for (const ses of cls.sessions) {
        const dateIso = toVnDateIso(ses.startsAt)
        if (!dateIso || dateIso < weekStart || dateIso > weekEnd) continue
        const startMinutes = toVnMinutes(dateIso, ses.startsAt)
        if (startMinutes === null) continue
        const parsedEnd = toVnMinutes(dateIso, ses.endsAt)
        const endMinutes =
          parsedEnd !== null && parsedEnd > startMinutes ? parsedEnd : startMinutes + 60
        const cancelled = (ses.status ?? '').toUpperCase() === 'CANCELLED'
        const isOtherCoach = viewerCoachId !== undefined && ses.coachId !== viewerCoachId
        const note = cancelled
          ? 'Đã hủy'
          : isOtherCoach
            ? `${ses.coachName || 'HLV khác'} phụ trách`
            : undefined
        const timeRange = `${formatTimeVn(ses.startsAt)}–${formatTimeVn(ses.endsAt)}`
        const roomLabel = ses.roomName || 'Chưa xếp phòng'

        entries.push({
          key: `coach-home-session-${cls.id}-${ses.id}`,
          dateIso,
          startMinutes,
          endMinutes,
          title: `${cls.name} · Buổi #${ses.seqNo}`,
          meta: `${timeRange} · ${roomLabel}`,
          note,
          theme: cancelled ? BLOCKED_THEME : getSportTheme(cls.sportName ?? ''),
          cancelled,
          label: `${cls.name} Buổi #${ses.seqNo} · ${timeRange} · ${roomLabel}${note ? ` · ${note}` : ''}`,
          onSelect: () => onNavigate(ROUTES.COACH.SESSIONS, { classId: String(cls.id) }),
        })
      }
    }
    return entries
  }, [classes, weekStart, weekEnd, viewerCoachId, onNavigate])

  const isCurrentWeek = weekStart === currentWeekStart

  return (
    <div className="flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
            Xin chào, {coachName}
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="primary"
              onClick={() => onNavigate(ROUTES.COACH.SESSIONS)}
            >
              <ClipboardCheck aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Điểm danh &amp; Kết quả</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onNavigate(ROUTES.COACH.PLANS)}
            >
              <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Kế hoạch tập</span>
            </Button>
            {routeAllowed(ROUTES.COACH.AI_RECOMMENDATIONS) && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS)}
              >
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Gợi ý AI</span>
              </Button>
            )}
            {canViewReports && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.COACH.REPORTS)}
              >
                <BarChart3 aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Báo cáo lớp</span>
              </Button>
            )}
          </div>
        </div>
        <PremiumDivider />
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="flex flex-col gap-3">
          <InlineBanner
            variant="error"
            title="Không thể tải tổng quan giảng dạy"
            description={errorMsg}
          />
          <div>
            <Button
              type="button"
              variant="secondary"
              isLoading={isLoading}
              loadingText="Đang thử lại..."
              onClick={() => {
                void loadClasses()
              }}
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Thử lại</span>
            </Button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && classes.length === 0 ? (
        <div className="flex flex-col gap-6">
          <CardGridSkeleton count={3} columns={3} label="Đang tải chỉ số giảng dạy..." />
          <ListRowsSkeleton rows={4} label="Đang tải lịch dạy và danh sách lớp..." />
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-6"
        >
          {/* Unified Hairline Telemetry Strip */}
          <section
            aria-label="Chỉ số giảng dạy"
            className="grid grid-cols-1 divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md sm:grid-cols-3 sm:divide-x sm:divide-y-0"
          >
            <div className="flex min-w-0 flex-col justify-between gap-2 px-5 py-4 sm:px-6 sm:py-5">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Lớp đang phụ trách
              </span>
              <p className="font-display text-[28px] font-bold leading-none tabular-nums text-text-primary">
                <AnimatedNumber value={telemetry.assignedClassCount} />
              </p>
              <span className="font-sans text-[12px] text-text-muted">
                Đang hoạt động:{' '}
                <strong className="tabular-nums text-text-secondary">
                  {telemetry.activeClassCount}
                </strong>
              </span>
            </div>

            <div className="flex min-w-0 flex-col justify-between gap-2 px-5 py-4 sm:px-6 sm:py-5">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Buổi dạy tuần này
              </span>
              <p className="font-display text-[28px] font-bold leading-none tabular-nums text-text-primary">
                <AnimatedNumber value={telemetry.sessionsThisWeek} />
              </p>
              <span className="font-sans text-[12px] tabular-nums text-text-muted">
                {formatDateVn(currentWeekStart).slice(0, 5)} –{' '}
                {formatDateVn(currentWeekEnd).slice(0, 5)}
              </span>
            </div>

            <div className="flex min-w-0 flex-col justify-between gap-2 px-5 py-4 sm:px-6 sm:py-5">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Buổi sắp tới hôm nay
              </span>
              <div className="flex items-baseline gap-2.5">
                <p className="font-display text-[28px] font-bold leading-none tabular-nums text-text-primary">
                  <AnimatedNumber value={telemetry.sessionsToday} />
                </p>
                {telemetry.sessionsToday > 0 && (
                  <span className="font-sans text-[12px] font-semibold text-brand-orange">
                    {formatDateVn(todayIso).slice(0, 5)}
                  </span>
                )}
              </div>
              <span className="font-sans text-[12px] text-text-muted">
                Tổng học viên:{' '}
                <strong className="tabular-nums text-text-secondary">
                  {telemetry.totalStudents}
                </strong>
              </span>
            </div>
          </section>

          {/* Weekly Schedule Board */}
          <section className="flex flex-col gap-3" aria-labelledby="coach-week-schedule-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CalendarDays aria-hidden="true" className="h-4 w-4 text-brand-orange" />
                <h2
                  id="coach-week-schedule-heading"
                  className="font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary"
                >
                  Lịch dạy tuần này
                </h2>
                <span className="font-sans text-[12px] tabular-nums text-text-muted">
                  {formatDateVn(weekStart)} – {formatDateVn(weekEnd)}
                </span>
              </div>

              <div className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.08] bg-[#0e0e12]/90 p-1">
                <button
                  type="button"
                  aria-label="Tuần trước"
                  onClick={() => setWeekStart((prev) => addDaysIso(prev, -7))}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] text-text-secondary transition-colors hover:bg-white/[0.06] hover:text-text-primary"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={isCurrentWeek}
                  onClick={() => setWeekStart(currentWeekStart)}
                  className={cn(
                    'rounded-[4px] px-2.5 py-1 font-sans text-[12px] font-medium transition-colors',
                    isCurrentWeek
                      ? 'cursor-default text-text-muted'
                      : 'cursor-pointer text-text-secondary hover:bg-white/[0.06] hover:text-text-primary',
                  )}
                >
                  Tuần này
                </button>
                <button
                  type="button"
                  aria-label="Tuần sau"
                  onClick={() => setWeekStart((prev) => addDaysIso(prev, 7))}
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[4px] text-text-secondary transition-colors hover:bg-white/[0.06] hover:text-text-primary"
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>

            <WeekCalendar
              weekStart={weekStart}
              todayIso={todayIso}
              entries={calendarEntries}
              label="Lịch dạy tuần này"
            />
          </section>

          {/* Assigned Classes List */}
          <section
            aria-labelledby="coach-assigned-classes-heading"
            className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <h2
                  id="coach-assigned-classes-heading"
                  className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary"
                >
                  Danh sách lớp đang phụ trách
                </h2>
                <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-text-secondary">
                  {classes.length}
                </span>
              </div>

            </div>

            {classes.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
                <p className="font-display text-[15px] font-semibold text-text-primary">
                  Chưa có lớp học nào được phân công
                </p>
                <p className="font-sans text-[13px] text-text-muted">
                  Các lớp bạn phụ trách hoặc dạy thay sẽ hiển thị ngay tại đây.
                </p>
              </div>
            ) : (
              <PaginatedRows rows={classes}>
                {(pageRows) => (
                  <ul className="divide-y divide-white/[0.06]">
                    {pageRows.map((cls) => {
                      const theme = getSportTheme(cls.sportName ?? '')
                      const statusInfo = formatClassStatusLabel(cls.status)
                      const enrolledCount = cls.roster.filter(
                        (r) => (r.status ?? '').toUpperCase() !== 'CANCELLED',
                      ).length
                      const { roomSummary, nextSessionLabel, activeSessionCount } =
                        summarizeClassSchedule(cls, todayIso)
                      const classIdStr = String(cls.id)

                      return (
                        <li
                          key={cls.id}
                          className="group relative flex flex-col justify-between gap-4 px-5 py-4 transition-colors hover:bg-white/[0.025] lg:flex-row lg:items-center"
                        >
                          {/* Sport accent bar */}
                          <span
                            aria-hidden="true"
                            className={cn(
                              'absolute bottom-3 left-2 top-3 w-[3px] rounded-full',
                              theme.bar,
                            )}
                          />

                          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pl-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-[15px] font-bold text-text-primary">
                                {cls.name}
                              </h3>
                              {cls.sportName && (
                                <span
                                  className={cn(
                                    'font-sans text-[12px] font-medium',
                                    theme.metaText,
                                  )}
                                >
                                  {cls.sportName}
                                </span>
                              )}
                              <span
                                className={cn(
                                  'rounded border px-1.5 py-0.5 font-sans text-[11px] font-medium',
                                  statusInfo.className,
                                )}
                              >
                                {statusInfo.label}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-[12px] text-text-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-text-muted/80" />
                                <span>{roomSummary}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5 tabular-nums">
                                <Users aria-hidden="true" className="h-3.5 w-3.5 text-text-muted/80" />
                                <span>{enrolledCount} học viên</span>
                              </span>
                              <span className="tabular-nums">
                                {activeSessionCount} buổi
                                {cls.startDate && cls.endDate
                                  ? ` · ${formatDateVn(cls.startDate).slice(0, 5)}–${formatDateVn(cls.endDate).slice(0, 5)}`
                                  : ''}
                              </span>
                              {nextSessionLabel && (
                                <span className="tabular-nums text-text-secondary">
                                  Buổi kế: {nextSessionLabel}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pl-3 lg:shrink-0 lg:pl-0">
                            <Button
                              type="button"
                              variant="primary"
                              onClick={() =>
                                onNavigate(ROUTES.COACH.SESSIONS, { classId: classIdStr })
                              }
                            >
                              Điểm danh
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() =>
                                onNavigate(ROUTES.COACH.PLANS, { classId: classIdStr })
                              }
                            >
                              Kế hoạch
                            </Button>
                            {routeAllowed(ROUTES.COACH.MEMBER_PROFILE) && (
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() =>
                                  onNavigate(ROUTES.COACH.MEMBER_PROFILE, { classId: classIdStr })
                                }
                              >
                                Hồ sơ HV
                              </Button>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </PaginatedRows>
            )}
          </section>
        </motion.div>
      )}
    </div>
  )
}
