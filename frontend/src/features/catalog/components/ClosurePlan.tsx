import { DatePicker } from '@/components/ui/DatePicker'
import type { RoomListItemDto } from '@/features/catalog/types/catalog.types'
import { useState } from 'react'
import { planErrors } from '../schemas/closurePlan'
import { shiftedEndTime } from '@/features/scheduling/schemas/classValidation'
import { SlotPicker } from '@/features/scheduling/components/SlotPicker'
import { Checkbox } from '@/components/ui/Checkbox'
import { formatDateTimeVn, todayIsoVn } from '@/utils/date'
import { splitIsoToVnDateTime, vnDateTimeToIso } from '../api/closureApi'
import type { AffectedSessionDto, SessionAction } from '../types/closure.types'

interface Props {
  sessions: AffectedSessionDto[]
  rooms: readonly RoomListItemDto[]
  actions: SessionAction[]
  onChange: (actions: SessionAction[]) => void
  blocked: { start: number; end: number; roomId?: number }
  onStartAfter?: (endsAt: string) => void
}

function initial(session: AffectedSessionDto): SessionAction {
  return { sessionId: session.sessionId, action: '', isEmergency: false, reason: '',
    newStartsAt: session.startsAt, newEndsAt: session.endsAt, newRoomId: 0 }
}

export function ClosurePlan({ sessions, rooms, actions, onChange, blocked, onStartAfter }: Props) {
  const [now] = useState(() => Date.now())
  const started = sessions.find(s => Date.parse(s.startsAt) <= now)
  if (started) return <div role="alert" className="space-y-2 text-sm">
    <p>{started.className} đã bắt đầu, không thể hủy hoặc đổi lịch.</p>
    {onStartAfter && <button className="rounded border border-border-divider p-2" type="button"
      onClick={() => onStartAfter(started.endsAt)}>Bắt đầu từ {formatDateTimeVn(started.endsAt)} và kiểm tra lại</button>}
  </div>
  if (!sessions.length) return <p className="text-sm text-status-success">Không có buổi trùng lịch.</p>
  const rows = sessions.map(s => actions.find(a => a.sessionId === s.sessionId) ?? initial(s))
  const errors = planErrors(sessions, rows, blocked.roomId ? 'room' : 'holiday')
  return <div className="min-w-0 space-y-3 text-sm">
    <p role="status">Đã chọn {errors.filter(error => !error).length}/{sessions.length} buổi. Mọi thay đổi sẽ được lưu cùng lúc.</p>
    {!blocked.roomId && <button data-testid="push-all" type="button" className="rounded border border-border-divider p-2"
      disabled={rows.every(a => a.action)}
      onClick={() => onChange(rows.map(a => a.action ? a : {...a, action:'PUSH_TO_END'}))}>Dời các buổi chưa chọn sau buổi cuối</button>}
    {sessions.map((s, i) => {
      const row = rows[i]
      const change = (patch: Partial<SessionAction>) => onChange(rows.map(a => a.sessionId === s.sessionId ? {...a,...patch} : a))
      const start = splitIsoToVnDateTime(row.newStartsAt)
      const end = splitIsoToVnDateTime(row.newEndsAt)
      const slot = {date:start.date, start:start.time, end:end.time, roomId:row.newRoomId}
      const move = (next: typeof slot) => {
        if (!next.date || !next.start || !next.end) return change({ newRoomId: 0 })
        change({newRoomId:next.roomId, newStartsAt:vnDateTimeToIso(next.date,next.start), newEndsAt:vnDateTimeToIso(next.date,next.end)})
      }
      return <fieldset key={s.sessionId} className="grid min-w-0 gap-3 rounded border border-border-divider p-3">
        <legend className="px-1 font-semibold">{s.className} · Buổi {s.seqNo}</legend>
        <p>{formatDateTimeVn(s.startsAt)} · {(Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60000} phút · {s.roomName}<br />{s.coachName} · {s.enrolledCount} học viên</p>
        <select data-testid={`closure-action-${s.sessionId}`} className="w-full rounded bg-bg-elevated p-2" aria-label={'Xử lý buổi ' + s.sessionId}
          value={row.action} onChange={e => change({ action: e.target.value, newRoomId: 0 })}>
          <option value="">Chọn phương án</option>
          <option value="RESCHEDULE">{blocked.roomId ? 'Đổi phòng hoặc dời lịch' : 'Dời sang ngày khác'}</option>
          {!blocked.roomId && <option value="PUSH_TO_END">Xếp lịch sau buổi cuối</option>}
          <option value="CANCEL">Hủy buổi, không tự động bù</option>
        </select>
        {row.action === 'CANCEL' && rows.filter(a => a.action === 'CANCEL' &&
          sessions.some(item => item.sessionId === a.sessionId && item.classId === s.classId)).length === s.scheduledCount &&
          <p role="alert" className="text-status-warning">Hủy hết các buổi còn lại có thể kết thúc lớp. Nếu muốn học bù, hãy xếp lịch bù từ Lịch trung tâm trước khi lưu.</p>}
        {row.action === 'PUSH_TO_END' && s.suggestedStart && <p>Dự kiến khi dời cả đợt vào {formatDateTimeVn(s.suggestedStart)}. Lịch sẽ được kiểm tra khi lưu.</p>}
        {row.action === 'RESCHEDULE' && <>
          <div className="flex flex-wrap gap-2">
            <label>Ngày mới <DatePicker required min={todayIsoVn()} value={slot.date} onChange={e => move({ ...slot, roomId: 0, date: e.target.value })} /></label>
            <label>Từ <input type="time" value={slot.start} onChange={event => {
              const start = event.target.value
              move({ ...slot, roomId: 0, start, end: shiftedEndTime(start, s) || slot.end })
            }} /></label>
            <label>Đến <input type="time" readOnly={!blocked.roomId} value={slot.end} onChange={e => move({ ...slot, roomId: 0, end: e.target.value })} /></label>
          </div>
          <SlotPicker classId={s.classId} rooms={rooms.filter(r => r.status === 'ACTIVE' && r.capacity >= s.capacity && r.sports.some(sport => sport.id === s.sportId))} value={slot} coachId={s.coachId}
            excludeId={s.sessionId} blocked={blocked} onChange={move} />
          {slot.roomId > 0 && <p>Phòng đã chọn · {rooms.find(r => r.id === slot.roomId)?.name}</p>}
        </>}
        {row.action && <>
          <label className="flex items-center gap-2"><Checkbox checked={row.isEmergency}
            onChange={e => change({isEmergency:e.target.checked})} />Cho phép thay đổi sát giờ</label>
          <label>Lý do {row.isEmergency || row.action === 'CANCEL' ? '(bắt buộc, 5–500 ký tự)' : '(tùy chọn)'}
            <input className="mt-1 block w-full rounded border border-border-divider p-2" value={row.reason}
              onChange={e => change({reason:e.target.value})} maxLength={500} />
          </label>
        </>}
        {row.action && errors[i] && <p role="status" className="text-status-warning">{errors[i]}</p>}
      </fieldset>
    })}
  </div>
}
