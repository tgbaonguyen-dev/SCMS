import { Select } from '@/components/ui/Select'
import { TimeField } from '@/components/ui/TimeField'
import { DatePicker } from '@/components/ui/DatePicker'
import type { RoomListItemDto } from '@/features/catalog/types/catalog.types'
import { useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { DEFAULT_PAGE_SIZE } from '@/features/management/managementQuery'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'
import { planErrors } from '../schemas/closurePlan'
import { NO_CHECKS, type PlanChecks } from '../schemas/closureChecks'
import { shiftedEndTime } from '@/features/scheduling/schemas/classValidation'
import { SlotPicker, type ReservedSlot } from '@/features/scheduling/components/SlotPicker'
import { Checkbox } from '@/components/ui/Checkbox'
import { formatDateTimeVn, normalizeTimeInput, todayIsoVn } from '@/utils/date'
import { splitIsoToVnDateTime, vnDateTimeToIso } from '../api/closureApi'
import type { AffectedSessionDto, SessionAction } from '../types/closure.types'

interface Props {
  sessions: AffectedSessionDto[]
  rooms: readonly RoomListItemDto[]
  actions: SessionAction[]
  onChange: (actions: SessionAction[]) => void
  blocked: { start: number; end: number; roomId?: number }
  onStartAfter?: (endsAt: string) => void
  /** Server rules read by the parent, which uses the same ones to keep Save locked. */
  checks?: PlanChecks
}

const noteTone = {
  warning: 'border-status-warning/40 bg-status-warning/10 text-status-warning',
  danger: 'border-status-danger/40 bg-status-danger/10 text-status-danger',
  success: 'border-status-success/40 bg-status-success/10 text-status-success',
} as const

function Note({ tone, children, role }: { tone: keyof typeof noteTone; children: ReactNode; role?: 'alert' | 'status' }) {
  const Icon = tone === 'success' ? CheckCircle2 : AlertTriangle
  return <div role={role} className={cn('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm', noteTone[tone])}>
    <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <div className="min-w-0 text-text-primary">{children}</div>
  </div>
}

function initial(session: AffectedSessionDto): SessionAction {
  return { sessionId: session.sessionId, action: '', isEmergency: false, reason: '',
    newStartsAt: session.startsAt, newEndsAt: session.endsAt, newRoomId: 0 }
}

export function ClosurePlan({ sessions, rooms, actions, onChange, blocked, onStartAfter, checks = NO_CHECKS }: Props) {
  const [drafts, setDrafts] = useState<Record<number, { start: string; end: string }>>({})
  const [now] = useState(() => Date.now())
  const heading = useRef<HTMLHeadingElement>(null)
  const started = sessions.find(s => Date.parse(s.startsAt) <= now)
  if (started) return <div className="space-y-2">
    <Note tone="danger" role="alert"><strong>{started.className}</strong> đã bắt đầu, không thể hủy hoặc đổi lịch.</Note>
    {onStartAfter && <Button variant="secondary" onClick={() => onStartAfter(started.endsAt)}>
      Bắt đầu từ {formatDateTimeVn(started.endsAt)} và kiểm tra lại</Button>}
  </div>
  if (!sessions.length) return <Note tone="success" role="status">Không có buổi học nào trùng lịch.</Note>
  const rows = sessions.map(s => actions.find(a => a.sessionId === s.sessionId) ?? initial(s))
  const errors = planErrors(sessions, rows, blocked.roomId ? 'room' : 'holiday', checks)
  const remaining = errors.filter(Boolean).length
  const items = sessions.map((session, index) => ({ session, row: rows[index], error: errors[index] }))
  return <section className="min-w-0 space-y-2 border-t border-border-divider pt-4" aria-label="Buổi học trùng lịch">
    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
      <div>
        <h3 ref={heading} tabIndex={-1} className="text-base font-semibold text-text-primary">{sessions.length} buổi trùng lịch</h3>
        <p role="status" className={cn('text-sm', remaining ? 'text-text-secondary' : 'text-status-success')}>
          {remaining ? `Còn ${remaining} buổi cần xử lý` : 'Đã xử lý tất cả các buổi'}
        </p>
      </div>
      {!blocked.roomId && <Button size="sm" variant="secondary" data-testid="push-all"
        disabled={rows.every(row => row.action)}
        onClick={() => onChange(rows.map(row => row.action ? row : { ...row, action: 'PUSH_TO_END' }))}>
        Dời các buổi chưa chọn sau buổi cuối
      </Button>}
    </div>
    <PaginatedRows rows={items} fixedPageSize={DEFAULT_PAGE_SIZE}
      onPageChange={() => heading.current?.focus()}>
      {(visible) => (
        <div className="divide-y divide-border-divider rounded-lg border border-border-divider bg-bg-surface">
          {visible.map(({ session: s, row, error }) => {
            const change = (patch: Partial<SessionAction>) => onChange(rows.map(a => a.sessionId === s.sessionId ? {...a,...patch} : a))
            const start = splitIsoToVnDateTime(row.newStartsAt)
            const end = splitIsoToVnDateTime(row.newEndsAt)
            const slot = {date:start.date, start:start.time, end:end.time, roomId:row.newRoomId}
            const draft = drafts[s.sessionId] ?? { start: slot.start, end: slot.end }
            const startTime = normalizeTimeInput(draft.start)
            const endTime = normalizeTimeInput(draft.end)
            const move = (next: typeof slot) => {
              if (!next.date || !next.start || !next.end) return change({ newRoomId: 0 })
              change({ newRoomId: next.roomId, newStartsAt: vnDateTimeToIso(next.date, next.start),
                newEndsAt: vnDateTimeToIso(next.date, next.end) })
            }
            const changeTime = (field: 'start' | 'end', value: string) => {
              const next = { ...draft, [field]: value }
              const newStart = normalizeTimeInput(next.start)
              if (field === 'start' && newStart) next.end = shiftedEndTime(newStart, s) || next.end
              const newEnd = normalizeTimeInput(next.end)
              setDrafts((previous) => ({ ...previous, [s.sessionId]: next }))
              if (newStart && newEnd) move({ ...slot, roomId: 0, start: newStart, end: newEnd })
              else change({ newRoomId: 0 })
            }
            // Slots the other sessions of this plan have already taken: locked here so two sessions never share one.
            const reserved: ReservedSlot[] = items.flatMap(({ session: other, row: otherRow }) =>
              other.sessionId === s.sessionId || otherRow.action !== 'RESCHEDULE' || !otherRow.newRoomId ? [] : [{
                startsAt: Date.parse(otherRow.newStartsAt), endsAt: Date.parse(otherRow.newEndsAt),
                roomId: otherRow.newRoomId, coachId: other.coachId, classId: other.classId,
                label: `${other.className} · Buổi ${other.seqNo}`,
              }])
            const reasonRequired = row.isEmergency || row.action === 'CANCEL'
            const reasonField = (
              <label className="block text-sm">
                {reasonRequired ? 'Lý do (bắt buộc)' : 'Lý do (tùy chọn)'}
                <input className="mt-1 block min-h-10 w-full rounded-lg border border-border-strong bg-bg-surface px-3 text-sm"
                  value={row.reason} required={reasonRequired} maxLength={500}
                  onChange={event => change({ reason: event.target.value })} />
              </label>
            )
            return <fieldset key={s.sessionId} className="min-w-0 space-y-2 px-3 py-2.5 sm:px-4">
              <legend className="sr-only">{s.className} · Buổi {s.seqNo}</legend>
              <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_15rem] sm:gap-4">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-text-primary">{s.className}
                    <span className="ml-2 whitespace-nowrap text-xs font-normal text-text-muted">Buổi {s.seqNo}</span>
                  </p>
                  <p className="break-words text-xs text-text-secondary">
                    {formatDateTimeVn(s.startsAt)} · {s.roomName}
                  </p>
                  <p className="break-words text-xs text-text-muted">
                    {s.coachName} · {s.enrolledCount} học viên · {(Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60000} phút
                  </p>
                </div>
                <Select data-testid={`closure-action-${s.sessionId}`} className="w-full"
                  aria-label={`Xử lý ${s.className}, buổi ${s.seqNo}`}
                  value={row.action} onChange={e => change({ action: e.target.value, newRoomId: 0 })}>
                  <option value="">Chọn phương án</option>
                  <option value="RESCHEDULE">{blocked.roomId ? 'Đổi phòng hoặc dời lịch' : 'Dời sang ngày khác'}</option>
                  {!blocked.roomId && <option value="PUSH_TO_END">Xếp lịch sau buổi cuối</option>}
                  <option value="CANCEL">Hủy buổi, không tự động bù</option>
                </Select>
              </div>
              {row.action === 'CANCEL' && rows.filter(a => a.action === 'CANCEL' &&
                sessions.some(item => item.sessionId === a.sessionId && item.classId === s.classId)).length === s.scheduledCount &&
                <Note tone="warning" role="alert">Hủy hết các buổi còn lại có thể kết thúc lớp. Nếu muốn học bù, hãy xếp lịch bù từ Lịch trung tâm trước khi lưu.</Note>}
              {row.action === 'RESCHEDULE' && <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="flex flex-col gap-2 text-[13px] font-medium">Ngày mới
                    <DatePicker required min={todayIsoVn()} value={slot.date} onChange={(event) => move({ ...slot, roomId: 0, date: event.target.value })} />
                  </label>
                  <TimeField label="Từ" required value={draft.start} onValueChange={(value) => changeTime('start', value)} />
                  <TimeField label="Đến" required readOnly={!blocked.roomId} value={draft.end}
                    onValueChange={(value) => changeTime('end', value)} />
                </div>
                <SlotPicker classId={s.classId} rooms={rooms.filter(r => r.status === 'ACTIVE' && r.capacity >= s.capacity && r.sports.some(sport => sport.id === s.sportId))}
                  value={{ ...slot, start: startTime ?? '', end: endTime ?? '' }} coachId={s.coachId}
                  excludeId={s.sessionId} blocked={blocked} reserved={reserved} openingHours={checks.policy.openingHours} onChange={(next) => {
                    setDrafts((previous) => ({ ...previous, [s.sessionId]: { start: next.start, end: next.end } }))
                    move(next)
                  }} />
                {slot.roomId > 0 && <Note tone="success">Phòng đã chọn: <strong>{rooms.find(r => r.id === slot.roomId)?.name}</strong></Note>}
              </>}
              {row.action && reasonRequired && reasonField}
              {row.action && error && <Note tone="warning" role="status">{error}</Note>}
              {row.action === 'PUSH_TO_END' && s.suggestedStart && (
                <p className="text-xs text-text-secondary">
                  Dự kiến xếp lại vào {formatDateTimeVn(s.suggestedStart)}. Lịch sẽ được kiểm tra khi lưu.
                </p>
              )}
              {row.action && (
                <>
                  <label className="flex items-center gap-2 text-sm"><Checkbox checked={row.isEmergency}
                    onChange={e => change({ isEmergency: e.target.checked })} />Cho phép thay đổi sát giờ
                    {Date.parse(s.startsAt) < now + checks.policy.minHours * 3_600_000 &&
                      <span className="text-status-warning">(bắt buộc: buổi bắt đầu sau chưa đầy {checks.policy.minHours} giờ)</span>}</label>
                  {!reasonRequired && reasonField}
                </>
              )}
            </fieldset>
          })}
        </div>
      )}
    </PaginatedRows>
  </section>
}
