import { useCallback, useEffect, useRef, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementHeading } from '@/components/management/ManagementTable'
import { CalendarViewSwitch } from '@/features/scheduling/components/CalendarViewSwitch'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { TableCardSkeleton } from '@/components/ui/Skeleton'
import { listAll, listRooms } from '@/features/catalog/api/catalogApi'
import { listRoomClosures } from '@/features/catalog/api/closureApi'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listActiveCoaches, listSessions } from '@/features/scheduling/api/classManagementApi'
import { CalendarNavigator } from '@/features/scheduling/components/CalendarNavigator'
import { CalendarSearchBox } from '@/features/scheduling/components/CalendarSearchBox'
import { matchesSearch } from '@/features/scheduling/utils/matchesSearch'
import { SessionListView } from '@/features/scheduling/components/SessionListView'
import { SessionPanel } from '@/features/scheduling/components/SessionPanel'
import { WeekCalendar } from '@/features/scheduling/components/WeekCalendar'
import { closureEntries, sessionEntry } from '@/features/scheduling/utils/calendarEntries'
import { useToast } from '@/hooks/useToast'
import {
  addDaysIso,
  formatDateVn,
  startOfWeekIso,
  todayIsoVn,
} from '@/utils/date'

type Layout = 'calendar' | 'list'

export function CenterSchedulePage() {
  const { showToast } = useToast()
  const [target] = useState(() => new URLSearchParams(window.location.search))
  const [weekStart, setWeekStart] = useState(() => {
    const day = target.get('day')
    return startOfWeekIso(day && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) ? day : todayIsoVn())
  })
  const [roomId, setRoomId] = useState('')
  const [coachId, setCoachId] = useState('')
  const [layout, setLayout] = useState<Layout>('calendar')
  const [query, setQuery] = useState('')
  const dialog = useFormInstance<{ classId: number; sessionId: number }>()
  const [saving, setSaving] = useState(false)
  const weekEnd = addDaysIso(weekStart, 6)

  const load = useCallback((signal: AbortSignal) => listSessions({
    fromDate: weekStart,
    toDate: weekEnd,
    roomId: roomId ? Number(roomId) : undefined,
    coachId: coachId ? Number(coachId) : undefined,
  }, signal), [weekStart, weekEnd, roomId, coachId])
  const { resource, retry } = useManagementQuery(load)
  // Closures belong to rooms, so a coach filter hides them.
  const loadClosures = useCallback((signal: AbortSignal) => listAll((paging, pageSignal) => listRoomClosures({
    page: paging.page,
    pageSize: paging.pageSize,
    fromDate: weekStart,
    toDate: weekEnd,
    roomId: roomId ? Number(roomId) : undefined,
  }, pageSignal), signal), [weekStart, weekEnd, roomId])
  const closures = useManagementQuery(!coachId ? loadClosures : undefined, { auxiliary: true })
  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const rooms = useManagementQuery(loadRooms, { auxiliary: true })
  const coaches = useManagementQuery(listActiveCoaches, { auxiliary: true })
  const roomList = rooms.resource.status === 'ready' ? rooms.resource.data : undefined
  const coachList = coaches.resource.status === 'ready' ? coaches.resource.data : undefined
  const sessions = resource.status === 'ready' ? resource.data : undefined
  const opened = useRef(false)
  useEffect(() => {
    if (!sessions || opened.current) return
    const session = sessions.find(s => s.id === Number(target.get('sessionId')) && s.classId === Number(target.get('classId')))
    if (session) {
      opened.current = true
      dialog.openIfIdle({ classId: session.classId, sessionId: session.id })
    }
  }, [dialog, sessions, target])
  const filterError = rooms.resource.status === 'error' ? rooms.resource.message
    : coaches.resource.status === 'error' ? coaches.resource.message : undefined
  const today = todayIsoVn()
  const blocks = !coachId && closures.resource.status === 'ready'
    ? closureEntries(closures.resource.data, weekStart) : []
  const visibleSessions = sessions?.filter((session) =>
    matchesSearch(query, `${session.className} ${session.sportName} ${session.roomName} ${session.coachName}`))
  const entries = visibleSessions ? [
    ...visibleSessions.map((session) => sessionEntry(session, 'room', {
      selected: dialog.current?.value.sessionId === session.id,
      onSelect: () => { if (!saving) dialog.open({ classId: session.classId, sessionId: session.id }) },
    })),
    ...blocks,
  ] : []

  /** Another week or filter: the open session may no longer be on screen. */
  function show(change: () => void) {
    if (saving) return
    if (dialog.current) dialog.close(dialog.current.key)
    change()
  }

  return (
    <>
      <ManagementHeading title="Lịch Trung Tâm" />
      <section
        aria-label="Điều hướng và bộ lọc lịch"
        className="flex flex-col gap-3.5 rounded-xl border border-border-default bg-bg-card p-4 backdrop-blur-md"
      >
        {layout === 'calendar' && (
          <CalendarSearchBox value={query} onChange={setQuery} matched={visibleSessions?.length} total={sessions?.length} />
        )}
        <div className={`flex flex-wrap items-center justify-between gap-3 ${layout === 'calendar' ? 'border-t border-white/[0.06] pt-3' : ''}`}>
          <CalendarViewSwitch<Layout> label="Dạng hiển thị" value={layout} onChange={setLayout}
            options={[{ value: 'calendar', label: 'Lịch tuần' }, { value: 'list', label: 'Danh sách' }]} />
          <CalendarNavigator unit="Tuần" title={`${formatDateVn(weekStart)} – ${formatDateVn(weekEnd)}`}
            onPrevious={() => show(() => setWeekStart(addDaysIso(weekStart, -7)))}
            onNext={() => show(() => setWeekStart(addDaysIso(weekStart, 7)))}
            onCurrent={() => show(() => setWeekStart(startOfWeekIso(today)))}
            onJump={(date) => show(() => setWeekStart(startOfWeekIso(date)))} />
        </div>
        <div className="flex flex-wrap items-end gap-3 border-t border-white/[0.06] pt-3">
          <ToolbarField label="Phòng">
            <Select aria-label="Lọc theo phòng" value={roomId} onChange={(event) => show(() => setRoomId(event.target.value))}>
              <option value="">Tất cả phòng</option>
              {roomList?.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
            </Select>
          </ToolbarField>
          <ToolbarField label="Huấn luyện viên">
            <Select aria-label="Lọc theo Huấn luyện viên" value={coachId} onChange={(event) => show(() => setCoachId(event.target.value))}>
              <option value="">Tất cả Huấn luyện viên</option>
              {coachList?.map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
            </Select>
          </ToolbarField>
          {(roomId || coachId) && (
            <Button variant="secondary" onClick={() => show(() => { setRoomId(''); setCoachId('') })}>Xóa bộ lọc</Button>
          )}
        </div>
      </section>
      {filterError && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc" description={filterError}
          actionLabel="Thử lại" onAction={() => { rooms.retry(); coaches.retry() }} />
      )}
      {!coachId && closures.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được lịch khóa phòng" description={closures.resource.message}
          actionLabel="Thử lại" onAction={closures.retry} />
      )}
      {dialog.current && (() => {
        const { key, value } = dialog.current
        return (
          <SessionPanel key={key} classId={value.classId} sessionId={value.sessionId} coaches={coachList}
            coachesError={coaches.resource.status === 'error' ? coaches.resource.message : undefined}
            onRetryCoaches={coaches.retry} onClose={() => dialog.close(key)} onOutdated={retry} onBusy={setSaving}
            onSaved={(title) => {
              dialog.close(key)
              showToast({ variant: 'success', title })
              retry()
            }} />
        )
      })()}
      {resource.status === 'loading' && (
        <TableCardSkeleton columns={5} rows={6} label="Đang tải lịch…" />
      )}
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được lịch" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {sessions && !sessions.length && (
        <p role="status" className="rounded-[8px] border border-border-default bg-bg-card p-6 text-center text-sm text-text-secondary backdrop-blur-md">
          Không có buổi học nào trong tuần này.
        </p>
      )}
      {layout === 'list' && sessions && sessions.length > 0 && (
        <SessionListView sessions={sessions} resetKey={`${weekStart}|${roomId}|${coachId}`}
          onSelect={(session) => { if (!saving) dialog.open({ classId: session.classId, sessionId: session.id }) }} />
      )}
      {layout === 'calendar' && query.trim() !== '' && sessions && sessions.length > 0 && visibleSessions?.length === 0 && (
        <p role="status" className="rounded-[8px] border border-border-default bg-bg-card p-6 text-center text-sm text-text-secondary backdrop-blur-md">
          Không có buổi nào khớp với tìm kiếm.
        </p>
      )}
      {layout === 'calendar' && sessions && entries.length > 0 && (
        <WeekCalendar label="Lịch tuần theo giờ" weekStart={weekStart} todayIso={today} entries={entries} />
      )}
    </>
  )
}
