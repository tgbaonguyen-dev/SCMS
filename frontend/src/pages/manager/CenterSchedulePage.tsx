import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementFilters, ManagementHeading } from '@/components/management/ManagementTable'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { listAll, listRooms } from '@/features/catalog/api/catalogApi'
import { listRoomClosures } from '@/features/catalog/api/closureApi'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listActiveCoaches, listSessions } from '@/features/scheduling/api/classManagementApi'
import { SessionPanel } from '@/features/scheduling/components/SessionPanel'
import { WeekCalendar } from '@/features/scheduling/components/WeekCalendar'
import { BLOCKED_THEME, closureEntries, sessionEntry, sportLegend } from '@/features/scheduling/utils/calendarEntries'
import { useToast } from '@/hooks/useToast'
import {
  addDaysIso,
  formatDateVn,
  maskVnDateInput,
  startOfWeekIso,
  todayIsoVn,
  vnDisplayToIsoDate,
} from '@/utils/date'

type View = 'room' | 'coach'

export function CenterSchedulePage() {
  const { showToast } = useToast()
  const [weekStart, setWeekStart] = useState(() => startOfWeekIso(todayIsoVn()))
  const [view, setView] = useState<View>('room')
  const [resourceId, setResourceId] = useState('')
  const [jump, setJump] = useState('')
  const [jumpError, setJumpError] = useState(false)
  const dialog = useFormInstance<{ classId: number; sessionId: number }>()
  const [saving, setSaving] = useState(false)
  const weekEnd = addDaysIso(weekStart, 6)

  const load = useCallback((signal: AbortSignal) => listSessions({
    fromDate: weekStart,
    toDate: weekEnd,
    roomId: view === 'room' && resourceId ? Number(resourceId) : undefined,
    coachId: view === 'coach' && resourceId ? Number(resourceId) : undefined,
  }, signal), [weekStart, weekEnd, view, resourceId])
  const { resource, retry } = useManagementQuery(load)
  // Closures belong to rooms, so only the room view draws them.
  const loadClosures = useCallback((signal: AbortSignal) => listAll((paging, pageSignal) => listRoomClosures({
    page: paging.page,
    pageSize: paging.pageSize,
    fromDate: weekStart,
    toDate: weekEnd,
    roomId: resourceId ? Number(resourceId) : undefined,
  }, pageSignal), signal), [weekStart, weekEnd, resourceId])
  const closures = useManagementQuery(view === 'room' ? loadClosures : undefined, { auxiliary: true })
  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const rooms = useManagementQuery(loadRooms, { auxiliary: true })
  const coaches = useManagementQuery(listActiveCoaches, { auxiliary: true })
  const roomList = rooms.resource.status === 'ready' ? rooms.resource.data : undefined
  const coachList = coaches.resource.status === 'ready' ? coaches.resource.data : undefined
  const sessions = resource.status === 'ready' ? resource.data : undefined
  const filterError = rooms.resource.status === 'error' ? rooms.resource.message
    : coaches.resource.status === 'error' ? coaches.resource.message : undefined
  const today = todayIsoVn()
  const blocks = view === 'room' && closures.resource.status === 'ready'
    ? closureEntries(closures.resource.data, weekStart) : []
  const blockCount = new Set(blocks.map((block) => block.key.split('-')[1])).size
  const entries = sessions ? [
    ...sessions.map((session) => sessionEntry(session, view, {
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

  function goTo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const date = vnDisplayToIsoDate(jump)
    setJumpError(!date)
    if (date) show(() => setWeekStart(startOfWeekIso(date)))
  }

  return (
    <>
      <ManagementHeading title="Lịch trung tâm"
        description="Buổi học của mọi lớp đã mở theo tuần. Chọn một buổi để dời lịch, đổi người dạy hoặc hủy." />
      <section aria-label="Điều hướng và bộ lọc lịch"
        className="flex flex-col gap-3 rounded border border-border-default bg-bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" className="px-3 py-2.5" onClick={() => show(() => setWeekStart(addDaysIso(weekStart, -7)))}>Tuần trước</Button>
            <p role="status" className="text-sm font-semibold text-text-primary max-sm:order-first max-sm:w-full">
              {formatDateVn(weekStart)} – {formatDateVn(weekEnd)}
            </p>
            <Button variant="secondary" className="px-3 py-2.5" onClick={() => show(() => setWeekStart(addDaysIso(weekStart, 7)))}>Tuần sau</Button>
            <Button variant="ghost" className="px-3 py-2.5" onClick={() => show(() => setWeekStart(startOfWeekIso(today)))}>Tuần này</Button>
          </div>
          <form noValidate onSubmit={goTo} className="flex items-center gap-2">
            <input aria-label="Đi tới ngày" placeholder="dd/mm/yyyy" inputMode="numeric" aria-invalid={jumpError}
              className={`${managementControl} w-[140px] ${jumpError ? 'border-status-danger' : ''}`} value={jump}
              onChange={(event) => { setJump(maskVnDateInput(event.target.value)); setJumpError(false) }} />
            <Button type="submit" variant="secondary" className="px-3 py-2.5">Đi tới</Button>
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ManagementFilters<View> label="Chế độ xem lịch" value={view}
            onChange={(next) => show(() => { setView(next); setResourceId('') })}
            options={[{ value: 'room', label: 'Theo phòng' }, { value: 'coach', label: 'Theo HLV' }]} />
          <select aria-label={view === 'room' ? 'Lọc theo phòng' : 'Lọc theo Huấn luyện viên'}
            className={managementControl} value={resourceId} onChange={(event) => show(() => setResourceId(event.target.value))}>
            <option value="">{view === 'room' ? 'Tất cả phòng' : 'Tất cả Huấn luyện viên'}</option>
            {view === 'room'
              ? roomList?.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)
              : coachList?.map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
          </select>
        </div>
      </section>
      {filterError && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc" description={filterError}
          actionLabel="Thử lại" onAction={() => { rooms.retry(); coaches.retry() }} />
      )}
      {view === 'room' && closures.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được lịch chặn phòng" description={closures.resource.message}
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
      {resource.status === 'loading' && <p role="status" className="text-sm text-text-muted">Đang tải lịch…</p>}
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được lịch" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {sessions && !sessions.length && (
        <p role="status" className="rounded border border-border-default bg-bg-surface p-5 text-sm text-text-secondary">
          Không có buổi học nào trong tuần này.
        </p>
      )}
      {sessions && entries.length > 0 && (
        <>
          <WeekCalendar label="Lịch tuần theo giờ" weekStart={weekStart} todayIso={today} entries={entries} />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-default bg-bg-surface px-4 py-2.5 text-xs">
            <ul aria-label="Chú giải màu" className="flex flex-wrap gap-x-4 gap-y-1 text-text-secondary">
              {[...sportLegend(sessions), ...(blocks.length ? [{ color: BLOCKED_THEME.dotColor, label: 'Chặn phòng' }] : [])]
                .map((item) => (
                  <li key={item.label} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.label}
                  </li>
                ))}
            </ul>
            <p className="text-text-muted">
              {sessions.length} buổi lớp{blockCount ? ` · ${blockCount} khung chặn phòng` : ''}
            </p>
          </div>
        </>
      )}
    </>
  )
}
