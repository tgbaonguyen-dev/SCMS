import { HolidayNotice } from '@/features/scheduling/components/HolidayNotice'
import { useCallback, useState } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementFilters } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listMyCoachSchedule } from '@/features/scheduling/api/classManagementApi'
import { CalendarNavigator } from '@/features/scheduling/components/CalendarNavigator'
import { MonthCalendar } from '@/features/scheduling/components/MonthCalendar'
import { WeekCalendar } from '@/features/scheduling/components/WeekCalendar'
import type { CalendarSession } from '@/features/scheduling/types/classManagement.types'
import { sessionEntry } from '@/features/scheduling/utils/calendarEntries'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import {
  addDaysIso,
  addMonthsIso,
  formatDateVn,
  monthGridDays,
  startOfWeekIso,
  todayIsoVn,
} from '@/utils/date'

type View = 'week' | 'month'

/** Screen: C01 · Lịch dạy | UC34 */
export function CoachSchedulePage({ onNavigate, onLoggedOut }: {
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  const { permissions, hasPermission } = usePortalPermissionCheck()
  const [view, setView] = useState<View>('week')
  /** Any day of the week or month on screen. */
  const [anchor, setAnchor] = useState(() => todayIsoVn())
  const [centerRequested, setCenterRequested] = useState(false)
  const canViewCenter = hasPermission('schedule.view_all')
  const showCenter = canViewCenter && centerRequested
  const today = todayIsoVn()
  const weekStart = startOfWeekIso(anchor)
  const grid = view === 'month' ? monthGridDays(anchor) : undefined
  const fromDate = grid?.[0] ?? weekStart
  const toDate = grid?.[grid.length - 1] ?? addDaysIso(weekStart, 6)
  const month = anchor.slice(0, 7)

  const load = useCallback((signal: AbortSignal) => listMyCoachSchedule({ fromDate, toDate }, signal), [fromDate, toDate])
  const { resource, retry } = useManagementQuery(showCenter ? undefined : load)
  const sessions = resource.status === 'ready' ? resource.data : undefined
  // The month grid also draws the days of the neighbouring months; totals cover the period named above.
  const inPeriod = view === 'week' ? sessions
    : sessions?.filter((session) => todayIsoVn(new Date(session.startsAt)).startsWith(month))

  /** Straight to the session workspace; without attendance rights, to the class instead. */
  function openSession(session: CalendarSession) {
    // While permissions are still being read the workspace route checks them itself.
    const canRecord = permissions === undefined || hasPermission('attendance.own')
    onNavigate(canRecord
      ? `${ROUTES.COACH.SESSIONS}?classId=${session.classId}&sessionId=${session.id}`
      : `${ROUTES.COACH.CLASSES}/${session.classId}`)
  }

  const entries = sessions?.map((session) => sessionEntry(session, 'room', { onSelect: () => openSession(session) })) ?? []
  const step = (direction: 1 | -1) => setAnchor(view === 'week'
    ? addDaysIso(anchor, 7 * direction)
    : addMonthsIso(anchor, direction))

  return (
    <CoachPortalLayout activeNav="schedule" title="Lịch Dạy"
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}
      headerAction={canViewCenter ? (
        <Button data-testid="coach-center-schedule" variant="secondary" onClick={() => setCenterRequested(!showCenter)}>
          {showCenter ? 'Về lịch của tôi' : 'Xem lịch toàn trung tâm'}
        </Button>
      ) : undefined}>
      <div className="flex flex-col gap-4">
        {showCenter ? (
          // The server returns only the Coach's own sessions here, so a "center" calendar would be incomplete.
          <InlineBanner variant="info" title="Lịch toàn trung tâm chưa khả dụng"
            description="Hệ thống hiện chỉ cung cấp cho Huấn luyện viên các buổi do chính mình dạy, nên chưa hiển thị được lịch đầy đủ của trung tâm." />
        ) : (
          <>
            <HolidayNotice from={fromDate} to={toDate} />
            <section
              aria-label="Điều hướng và chế độ xem lịch"
              className="flex flex-col gap-3.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md"
            >
              <CalendarNavigator unit={view === 'week' ? 'Tuần' : 'Tháng'}
                title={view === 'week'
                  ? `${formatDateVn(fromDate)} – ${formatDateVn(toDate)}`
                  : `Tháng ${anchor.slice(5, 7)}/${anchor.slice(0, 4)}`}
                onPrevious={() => step(-1)} onNext={() => step(1)}
                onCurrent={() => setAnchor(today)} onJump={setAnchor} />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
                <ManagementFilters<View> label="Chế độ xem lịch" value={view} onChange={setView}
                  options={[{ value: 'week', label: 'Tuần' }, { value: 'month', label: 'Tháng' }]} />
                {sessions && inPeriod && entries.length > 0 && (
                  <p className="font-sans text-xs font-medium tabular-nums text-text-muted">
                    {summarize(inPeriod, view)}
                  </p>
                )}
              </div>
            </section>
            {resource.status === 'loading' && (
              <div
                role="status"
                className="flex items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 px-4 py-3 text-sm text-text-muted backdrop-blur-md"
              >
                <span className="size-2 animate-pulse rounded-full bg-brand-orange/80" aria-hidden="true" />
                Đang tải lịch…
              </div>
            )}
            {resource.status === 'error' && (
              <InlineBanner variant="error" title="Không tải được lịch dạy" description={resource.message}
                actionLabel="Thử lại" onAction={retry} />
            )}
            {inPeriod && !inPeriod.length && (
              <p
                role="status"
                className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 text-center text-sm text-text-secondary backdrop-blur-md"
              >
                Bạn chưa có buổi dạy nào trong khoảng này.
              </p>
            )}
            {sessions && inPeriod && entries.length > 0 && (
              view === 'week'
                ? <WeekCalendar label="Lịch dạy theo giờ" weekStart={weekStart} todayIso={today} entries={entries} />
                : <MonthCalendar label="Lịch dạy theo tháng" monthIso={anchor} todayIso={today} entries={entries} listOnMobile />
            )}
          </>
        )}
      </div>
    </CoachPortalLayout>
  )
}

function summarize(sessions: CalendarSession[], view: View): string {
  const taught = sessions.filter((session) => session.status !== 'CANCELLED')
  const cancelled = sessions.length - taught.length
  return [
    `${taught.length} buổi dạy trong ${view === 'week' ? 'tuần' : 'tháng'}`,
    `${taught.filter((session) => session.isSubstitute).length} buổi dạy thay`,
    cancelled ? `${cancelled} buổi đã hủy` : undefined,
  ].filter(Boolean).join(' · ')
}
