import { HolidayNotice } from '@/features/scheduling/components/HolidayNotice'
import { useCallback, useState } from 'react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { CalendarViewSwitch } from '@/features/scheduling/components/CalendarViewSwitch'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listMyCoachSchedule } from '@/features/scheduling/api/classManagementApi'
import { CalendarSearchBox } from '@/features/scheduling/components/CalendarSearchBox'
import { matchesSearch } from '@/features/scheduling/utils/matchesSearch'
import { SessionListView } from '@/features/scheduling/components/SessionListView'
import { CalendarNavigator } from '@/features/scheduling/components/CalendarNavigator'
import { MonthCalendar } from '@/features/scheduling/components/MonthCalendar'
import { WeekCalendar } from '@/features/scheduling/components/WeekCalendar'
import type { CalendarSession } from '@/features/scheduling/types/classManagement.types'
import { SessionDetailDialog } from '@/features/scheduling/components/SessionDetailDialog'
import { formatTimeRange, statusTone } from '@/features/scheduling/utils/classSchedule'
import { getSportTheme } from '@/features/scheduling/utils/sportTheme'
import { SESSION_STATUS_META, getEnumMeta } from '@/utils/enumLabels'
import { BLOCKED_THEME, sessionEntry } from '@/features/scheduling/utils/calendarEntries'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import {
  addDaysIso,
  addMonthsIso,
  formatDateVn,
  monthGridDays,
  startOfWeekIso,
  todayIsoVn,
} from '@/utils/date'

type View = 'week' | 'month' | 'list'

/** Screen: C01 · Lịch dạy | UC34 */
export function CoachSchedulePage({ onNavigate, onLoggedOut }: {
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  const { permissions, hasPermission } = usePortalPermissionCheck()
  const [view, setView] = useState<View>('week')
  /** Any day of the week or month on screen. */
  const [anchor, setAnchor] = useState(() => todayIsoVn())
  const [query, setQuery] = useState('')
  const [centerRequested, setCenterRequested] = useState(false)
  const canViewCenter = hasPermission('schedule.view_all')
  const showCenter = canViewCenter && centerRequested
  const today = todayIsoVn()
  const weekStart = startOfWeekIso(anchor)
  // The list shows the week on screen, like the week calendar.
  const grid = view === 'month' ? monthGridDays(anchor) : undefined
  const fromDate = grid?.[0] ?? weekStart
  const toDate = grid?.[grid.length - 1] ?? addDaysIso(weekStart, 6)
  const month = anchor.slice(0, 7)

  const load = useCallback((signal: AbortSignal) => listMyCoachSchedule({ fromDate, toDate }, signal), [fromDate, toDate])
  const { resource, retry } = useManagementQuery(showCenter ? undefined : load)
  const sessions = resource.status === 'ready' ? resource.data : undefined
  // The month grid also draws the days of the neighbouring months; totals cover the period named above.
  const inPeriod = view !== 'month' ? sessions
    : sessions?.filter((session) => todayIsoVn(new Date(session.startsAt)).startsWith(month))

  const [openedSessionId, setOpenedSessionId] = useState<number>()
  const openSession = (session: CalendarSession) => setOpenedSessionId(session.id)
  const opened = openedSessionId === undefined ? undefined : sessions?.find((session) => session.id === openedSessionId)
  // While permissions are still being read the workspace route checks them itself.
  const canRecord = permissions === undefined || hasPermission('attendance.own')

  const searchable = (session: CalendarSession) =>
    matchesSearch(query, `${session.className} ${session.sportName} ${session.roomName} ${session.coachName}`)
  const matching = inPeriod?.filter(searchable)
  const entries = sessions?.filter(searchable).map((session) => sessionEntry(session, 'room', { onSelect: () => openSession(session) })) ?? []
  const step = (direction: 1 | -1) => setAnchor(view === 'month'
    ? addMonthsIso(anchor, direction)
    : addDaysIso(anchor, 7 * direction))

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
              className="flex flex-col gap-3.5 rounded-xl border border-border-default bg-bg-card p-4 backdrop-blur-md"
            >
              {view !== 'list' && (
                <CalendarSearchBox value={query} onChange={setQuery} matched={matching?.length} total={inPeriod?.length} />
              )}
              <div className={`flex flex-wrap items-center justify-between gap-3 ${view !== 'list' ? 'border-t border-white/[0.06] pt-3' : ''}`}>
                <CalendarViewSwitch<View> label="Chế độ xem lịch" value={view} onChange={setView}
                  options={[{ value: 'week', label: 'Tuần' }, { value: 'month', label: 'Tháng' }, { value: 'list', label: 'Danh sách' }]} />
                <CalendarNavigator unit={view === 'month' ? 'Tháng' : 'Tuần'}
                  title={view === 'month'
                    ? `Tháng ${anchor.slice(5, 7)}/${anchor.slice(0, 4)}`
                    : `${formatDateVn(fromDate)} – ${formatDateVn(toDate)}`}
                  onPrevious={() => step(-1)} onNext={() => step(1)}
                  onCurrent={() => setAnchor(today)} onJump={setAnchor} />
              </div>
            </section>
            {resource.status === 'loading' && (
              <div
                role="status"
                className="flex items-center gap-2.5 rounded-xl border border-border-default bg-bg-card px-4 py-3 text-sm text-text-muted backdrop-blur-md"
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
                className="rounded-xl border border-border-default bg-bg-card p-6 text-center text-sm text-text-secondary backdrop-blur-md"
              >
                Bạn chưa có buổi dạy nào trong khoảng này.
              </p>
            )}
            {view !== 'list' && query.trim() !== '' && inPeriod !== undefined && inPeriod.length > 0 && matching?.length === 0 && (
              <p role="status" className="rounded-xl border border-border-default bg-bg-card p-6 text-center text-sm text-text-secondary backdrop-blur-md">
                Không có buổi nào khớp với tìm kiếm.
              </p>
            )}
            {view === 'list' && inPeriod && inPeriod.length > 0 && (
              <SessionListView sessions={inPeriod} resetKey={fromDate} onSelect={openSession} />
            )}
            {sessions && inPeriod && entries.length > 0 && view !== 'list' && (
              view === 'week'
                ? <WeekCalendar label="Lịch dạy theo giờ" weekStart={weekStart} todayIso={today} entries={entries} />
                : <MonthCalendar label="Lịch dạy theo tháng" monthIso={anchor} todayIso={today} entries={entries} listOnMobile />
            )}
          </>
        )}
      </div>
      {opened && (() => {
        const meta = getEnumMeta(SESSION_STATUS_META, opened.status)
        const note = [opened.sessionType === 'MAKEUP' ? 'Học bù' : opened.sessionType === 'EXTRA' ? 'Bổ sung' : undefined,
          opened.isSubstitute ? 'Dạy thay' : undefined].filter(Boolean).join(' · ')
        return (
          <SessionDetailDialog title={`${opened.className} · Buổi ${opened.seqNo}`} sportName={opened.sportName}
            sportColor={opened.status === 'CANCELLED' ? BLOCKED_THEME.dotColor : getSportTheme(opened.sportName).dotColor}
            status={{ label: meta.label, tone: statusTone(meta) }}
            rows={[
              { label: 'Ngày & giờ', value: <span className="whitespace-nowrap tabular-nums">{formatDateVn(opened.startsAt)} · {formatTimeRange(opened.startsAt, opened.endsAt)}</span> },
              { label: 'Phòng tập', value: opened.roomName },
              ...(note ? [{ label: 'Ghi chú', value: note }] : []),
              ...(opened.cancelReason ? [{ label: 'Lý do hủy', value: opened.cancelReason }] : []),
            ]}
            onClose={() => setOpenedSessionId(undefined)}
            actions={(
              <>
                <Button variant="secondary" onClick={() => onNavigate(`${ROUTES.COACH.CLASSES}/${opened.classId}`)}>Xem lớp</Button>
                {canRecord && (
                  <Button onClick={() => onNavigate(`${ROUTES.COACH.SESSIONS}?classId=${opened.classId}&sessionId=${opened.id}`)}>
                    Mở buổi học
                  </Button>
                )}
              </>
            )} />
        )
      })()}
    </CoachPortalLayout>
  )
}
