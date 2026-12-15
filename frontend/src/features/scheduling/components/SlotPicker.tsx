import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useState } from 'react'
import { listSessions, listSharedClasses } from '../api/classManagementApi'
import { listAll } from '@/features/catalog/api/catalogApi'
import { listRoomClosures, listHolidayClosures, vnDateTimeToIso } from '@/features/catalog/api/closureApi'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { sessionDurationError } from '../schemas/classValidation'
import { addDaysIso, formatDateVn, timeToMinutes, todayIsoVn } from '@/utils/date'

export interface Slot {
  date: string
  start: string
  end: string
  roomId: number
}

interface Props {
  rooms: readonly { id: number; name: string; capacity: number }[]
  value: Slot
  coachId: number
  classId?: number
  excludeId?: number
  onChange: (slot: Slot) => void
  blocked?: { start: number; end: number; roomId?: number }
}

export function SlotPicker({ rooms, value, coachId, classId, excludeId, onChange, blocked }: Props) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const fromDate = value.date || todayIsoVn()
  const load = useCallback(async (signal: AbortSignal) => {
    const toDate = addDaysIso(fromDate, 6)
    const [sessions, closures, holidays, shared] = await Promise.all([
      listSessions({ fromDate, toDate }, signal),
      listAll((paging, inner) => listRoomClosures({ ...paging, fromDate, toDate }, inner), signal),
      listHolidayClosures(undefined, signal),
      classId ? listSharedClasses(classId, signal) : Array<number>(),
    ])
    return { sessions, closures, holidays, shared }
  }, [fromDate, classId])
  const { resource, retry } = useManagementQuery(load)
  if (resource.status === 'error') return <button type="button" onClick={retry}>Không tải được lịch. Thử lại</button>
  if (resource.status !== 'ready') return <p role="status">Đang kiểm tra lịch phòng…</p>
  if (!value.date || timeToMinutes(value.start) === null || timeToMinutes(value.end) === null) {
    return <p>Chọn ngày, giờ bắt đầu và giờ kết thúc để xem lịch phòng.</p>
  }
  const durationError = sessionDurationError(value.start, value.end)
  if (durationError) return <p role="alert">{durationError}</p>
  const { sessions, closures, holidays, shared } = resource.data
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(fromDate, i))

  function unavailable(date: string, roomId: number) {
    const start = Date.parse(vnDateTimeToIso(date, value.start))
    const end = Date.parse(vnDateTimeToIso(date, value.end))
    if (start <= now) return 'Đã qua'
    if (holidays.some(h => h.startDate <= date && h.endDate >= date)) return 'Ngày nghỉ'
    if (blocked && (!blocked.roomId || blocked.roomId === roomId) && blocked.start < end && blocked.end > start)
      return 'Không khả dụng'
    if (closures.some(c => c.roomId === roomId && c.status === 'ACTIVE' && Date.parse(c.startsAt) < end && Date.parse(c.endsAt) > start))
      return 'Khóa phòng'
    const busy = sessions.filter(s => s.id !== excludeId && s.status !== 'CANCELLED' && Date.parse(s.startsAt) < end && Date.parse(s.endsAt) > start)
    if (busy.some(s => s.classId === classId)) return 'Trùng lịch lớp'
    const conflict = busy.find(s => shared.includes(s.classId))
    if (conflict) return 'Trùng học viên · ' + conflict.className
    if (busy.some(s => s.coachId === coachId)) return 'HLV bận'
    if (busy.some(s => s.roomId === roomId)) return 'Có lớp'
    return ''
  }

  return <section className="min-w-0 space-y-2 text-sm">
    <p className="font-semibold">Chọn phòng và ngày · {value.start} – {value.end}</p>
    <PaginatedRows rows={rooms}>
      {(pageRows) => (
        <div data-testid="slot-grid" className="max-h-64 overflow-auto rounded-lg border border-border-divider">
          <table className="w-full whitespace-nowrap text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-bg-elevated"><tr><th className="p-2">Phòng</th>
              {days.map(day => <th key={day} className="p-2 text-center">{formatDateVn(day).slice(0, 5)}</th>)}
            </tr></thead>
            <tbody>{pageRows.map(room => <tr key={room.id} className="border-t border-border-divider">
              <th className="sticky left-0 bg-bg-elevated px-2">{room.name}<span className="block font-normal">{room.capacity} chỗ</span></th>
              {days.map(day => {
                const reason = unavailable(day, room.id)
                const selected = value.roomId === room.id && value.date === day
                return <td key={day} className="p-1"><button type="button" disabled={!!reason}
                  aria-pressed={selected && !reason} aria-label={[room.name, formatDateVn(day), reason || 'Chọn'].join(' ')}
                  className="min-h-11 w-full rounded border border-border-divider px-2 focus-visible:outline-2 focus-visible:outline-brand-orange aria-pressed:bg-brand-orange/10 text-status-success enabled:hover:border-brand-orange disabled:text-text-muted aria-pressed:border-brand-orange aria-pressed:text-brand-orange"
                  onClick={() => onChange({ ...value, date: day, roomId: room.id })}>
                  {reason || (selected ? 'Đã chọn' : 'Trống')}
                </button></td>
              })}
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </PaginatedRows>
    {!rooms.length && <p>Không có phòng phù hợp.</p>}
    {!!rooms.length && !rooms.some(room => days.some(day => !unavailable(day, room.id))) &&
      <p role="status">Không còn phòng trống trong khung giờ này. Hãy đổi giờ hoặc ngày.</p>}
    <p className="text-xs leading-relaxed text-text-secondary">Đổi ngày hoặc giờ để xem khung khác. Hệ thống kiểm tra lại lịch học viên khi lưu.</p>
  </section>
}
