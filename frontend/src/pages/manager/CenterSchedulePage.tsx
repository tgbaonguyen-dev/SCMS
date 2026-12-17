import { DatePicker } from '@/components/ui/DatePicker'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementHeading } from '@/components/management/ManagementTable'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { TableCardSkeleton } from '@/components/ui/Skeleton'
import { listAll, listRooms } from '@/features/catalog/api/catalogApi'
import { listRoomClosures } from '@/features/catalog/api/closureApi'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listActiveCoaches, listSessions } from '@/features/scheduling/api/classManagementApi'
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

type View = 'room' | 'coach'

export function CenterSchedulePage() {
  const { showToast } = useToast()
  const [target] = useState(() => new URLSearchParams(window.location.search))
  const [weekStart, setWeekStart] = useState(() => {
    const day = target.get('day')
    return startOfWeekIso(day && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) ? day : todayIsoVn())
  })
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
  const blocks = view === 'room' && closures.resource.status === 'ready'
    ? closureEntries(closures.resource.data, weekStart) : []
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
    setJumpError(!jump)
    if (jump) show(() => setWeekStart(startOfWeekIso(jump)))
  }

  return (
    <>
      <ManagementHeading title="Lịch Trung Tâm" />
      <section
        aria-label="Điều hướng và bộ lọc lịch"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-white/[0.08] bg-[#0e1017]/90 px-4 py-3 backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-[6px] border border-white/[0.09] bg-[#090a0f] p-0.5">
            <button
              type="button"
              aria-label="Tuần trước"
              onClick={() => show(() => setWeekStart(addDaysIso(weekStart, -7)))}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] text-text-secondary transition-colors hover:bg-white/[0.07] hover:text-text-primary"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => show(() => setWeekStart(startOfWeekIso(today)))}
              className="inline-flex h-8 cursor-pointer items-center rounded-[4px] px-3 text-xs font-semibold text-text-primary transition-colors hover:bg-white/[0.07]"
            >
              Tuần này
            </button>
            <button
              type="button"
              aria-label="Tuần sau"
              onClick={() => show(() => setWeekStart(addDaysIso(weekStart, 7)))}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] text-text-secondary transition-colors hover:bg-white/[0.07] hover:text-text-primary"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <p role="status" className="whitespace-nowrap font-display text-[15px] font-bold tabular-nums text-text-primary">
            {formatDateVn(weekStart)} – {formatDateVn(weekEnd)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Chế độ xem lịch"
            className="inline-flex rounded-[6px] border border-white/[0.09] bg-[#090a0f] p-0.5"
          >
            {(
              [
                { value: 'room', label: 'Theo phòng' },
                { value: 'coach', label: 'Theo HLV' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={view === opt.value}
                onClick={() => show(() => { setView(opt.value); setResourceId('') })}
                className={`cursor-pointer rounded-[4px] px-3 py-1.5 font-sans text-xs font-semibold transition-colors ${
                  view === opt.value
                    ? 'bg-brand-orange text-[#09090b]'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Select
            aria-label={view === 'room' ? 'Lọc theo phòng' : 'Lọc theo Huấn luyện viên'}
            className={`${managementControl} min-h-9 py-1.5 text-xs`}
            value={resourceId}
            onChange={(event) => show(() => setResourceId(event.target.value))}
          >
            <option value="">{view === 'room' ? 'Tất cả phòng' : 'Tất cả Huấn luyện viên'}</option>
            {view === 'room'
              ? roomList?.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)
              : coachList?.map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
          </Select>

          <form onSubmit={goTo} className="flex items-center gap-1.5">
            <DatePicker
              aria-label="Đi tới ngày"
              aria-invalid={jumpError}
              className={`${managementControl} min-h-9 w-[164px] py-1.5 text-xs ${jumpError ? 'border-status-danger' : ''}`}
              value={jump}
              onChange={(event) => { setJump(event.target.value); setJumpError(false) }}
            />
            <Button type="submit" variant="secondary" className="min-h-9 px-3 py-1.5 text-[11px]">
              Đi tới
            </Button>
          </form>
        </div>
      </section>
      {filterError && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc" description={filterError}
          actionLabel="Thử lại" onAction={() => { rooms.retry(); coaches.retry() }} />
      )}
      {view === 'room' && closures.resource.status === 'error' && (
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
        <p role="status" className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-6 text-center text-sm text-text-secondary backdrop-blur-md">
          Không có buổi học nào trong tuần này.
        </p>
      )}
      {sessions && entries.length > 0 && (
        <WeekCalendar label="Lịch tuần theo giờ" weekStart={weekStart} todayIso={today} entries={entries} />
      )}
    </>
  )
}
