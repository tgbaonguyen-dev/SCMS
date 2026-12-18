import { TimeField } from '@/components/ui/TimeField'
import { normalizeTimeInput } from '@/utils/date'
import { DatePicker } from '@/components/ui/DatePicker'
import { getPublicOpeningHoursApi } from '@/features/catalog/api/publicApi'
import { sessionDurationError } from '@/features/scheduling/schemas/classValidation'
import { useCallback, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { httpRequest } from '@/lib/http/httpClient'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { Checkbox } from '@/components/ui/Checkbox'
import { vnDateTimeToIso } from '@/features/catalog/api/closureApi'
import { addDaysIso, formatDateVn, todayIsoVn } from '@/utils/date'
import { getEligibleRooms, type CoachOption } from '../api/classManagementApi'
import type { ClassDetail, ClassSession } from '../types/classManagement.types'
import { SlotPicker } from './SlotPicker'

interface Props {
  record: ClassDetail
  coaches?: CoachOption[]
  original?: ClassSession
  onSaved: (message: string) => void
  onBusy?: (value: boolean) => void
}

export function AddSession({ record, coaches, original, onSaved, onBusy }: Props) {
  const [open, setOpen] = useState(!!original)
  const [sourceId, setSourceId] = useState(original?.id)
  const [reason, setReason] = useState('')
  const [emergency, setEmergency] = useState(false)
  const [selectedCoach, setCoachId] = useState(record.coachId)
  const qualified = coaches?.filter(c => c.sportIds.includes(record.sportId))
  const coachId = qualified?.some(c => c.id === selectedCoach) ? selectedCoach : 0
  const [slot, setSlot] = useState({
    roomId: 0, date: addDaysIso(record.endDate, 1),
    start: record.startTime.slice(0, 5), end: record.endTime.slice(0, 5),
  })
  function changeTime(patch: Partial<typeof slot>) {
    setSlot({ ...slot, ...patch, roomId: 0 })
  }

  const { run, error, pending } = useCatalogMutation()
  const load = useCallback((signal: AbortSignal) => getEligibleRooms(record.courseId, record.maxStudents, signal),
    [record.courseId, record.maxStudents])
  const rooms = useManagementQuery(open ? load : undefined, { auxiliary: true })
  const eligible = rooms.resource.status === 'ready' ? rooms.resource.data : []
  const cancelled = record.sessions.filter(item => item.status === 'CANCELLED' &&
    !record.sessions.some(other => other.makeupForSessionId === item.id && other.status !== 'CANCELLED'))
  const hours = useManagementQuery(open ? getPublicOpeningHoursApi : undefined, { auxiliary: true })
  if (record.status !== 'OPEN' && record.status !== 'ONGOING') return null
  const day = new Date(slot.date).getUTCDay() || 7
  const schedule = hours.resource.status === 'ready' ? hours.resource.data.find(h => h.dayOfWeek === day) : undefined
  const timeError = sessionDurationError(slot.start, slot.end) ||
    (hours.resource.status === 'loading' ? 'Đang kiểm tra giờ mở cửa…'
      : !schedule ? 'Không xác định được giờ mở cửa.'
      : schedule.isClosed ? 'Trung tâm nghỉ ngày này.'
      : slot.start < schedule.openTime.slice(0, 5) || slot.end > schedule.closeTime.slice(0, 5)
        ? 'Chọn giờ trong khoảng ' + schedule.openTime + ' – ' + schedule.closeTime : '')
  if (!open) return <Button data-testid="add-session" variant="secondary" onClick={() => setOpen(true)}>Thêm buổi học</Button>

  const starts = normalizeTimeInput(slot.start)
  const ends = normalizeTimeInput(slot.end)
  const validTimeRange = starts !== null && ends !== null && starts < ends

  function save() {
    if (!coachId || !validTimeRange) return
    void run(async () => {
      onBusy?.(true)
      try {
        await httpRequest<ClassSession>('/api/sessions', { method: 'POST', body: {
          classId: record.id, roomId: slot.roomId, coachId,
          startsAt: vnDateTimeToIso(slot.date, starts), endsAt: vnDateTimeToIso(slot.date, ends),
          sessionType: sourceId ? 'MAKEUP' : 'EXTRA', makeupForSessionId: sourceId,
          cancelOriginal: !!original, reason: reason.trim(), isEmergency: emergency,
        } })
        setOpen(false)
        onSaved(sourceId ? 'Đã xếp buổi học bù' : 'Đã thêm buổi học')
      } finally {
        onBusy?.(false)
      }
    })
  }

  return <fieldset disabled={pending} className="grid min-w-0 gap-4 rounded-lg border border-border-divider p-4 text-sm">
    <legend className="px-2 font-semibold">{original ? 'Hủy và xếp lịch bù' : 'Thêm buổi học'}</legend>
    <CatalogWriteError message={error} />
    {!original && <Select aria-label="Mục đích buổi học" value={sourceId ? String(sourceId) : ''}
      onChange={event => setSourceId(Number(event.target.value) || undefined)}>
      <option value="">Buổi bổ sung</option>
      {cancelled.map(s => <option key={s.id} value={s.id}>Học bù buổi {s.seqNo} · {formatDateVn(s.startsAt)}</option>)}
    </Select>}
    <label>Huấn luyện viên
      <Select aria-label="Huấn luyện viên dạy buổi mới" value={coachId ? String(coachId) : ''} onChange={event => {
        setCoachId(Number(event.target.value))
        setSlot({ ...slot, roomId: 0 })
      }}>
        <option value="" disabled>{coaches ? 'Chọn HLV được gán môn' : 'Đang tải HLV…'}</option>
        {qualified?.map(c => <option key={c.id} value={c.id}>{c.fullName}</option>)}
      </Select>
    </label>
    <div className="grid gap-2 sm:grid-cols-3">
      <label>Ngày học<DatePicker required className="w-full rounded border border-border-divider p-2" min={todayIsoVn()} value={slot.date} onChange={e => changeTime({date:e.target.value})} /></label>
      <TimeField label="Bắt đầu" required value={slot.start} onValueChange={(start) => changeTime({ start })} />
      <TimeField label="Kết thúc" required value={slot.end} onValueChange={(end) => changeTime({ end })} />
    </div>
    {timeError && <p role="status">{timeError}</p>}
    {hours.resource.status === 'error' && <button type="button" onClick={hours.retry}>Thử tải lại giờ mở cửa</button>}
    {rooms.resource.status === 'error' ? <button type="button" onClick={rooms.retry}>Không tải được phòng. Thử lại</button>
      : <SlotPicker classId={record.id} rooms={eligible} coachId={coachId} value={{ ...slot, start: starts ?? '', end: ends ?? '' }} onChange={setSlot} excludeId={original?.id} />}
    <p>{eligible.find(r => r.id === slot.roomId)?.name ?? 'Chọn một ô trống trên lịch'} · Không thu thêm học phí
      {slot.date > record.endDate && ' · Kết thúc lớp ngày ' + formatDateVn(slot.date)}</p>
    <label className="flex items-center gap-2"><Checkbox checked={emergency} onChange={e => setEmergency(e.target.checked)} />Cho phép thay đổi sát giờ</label>
    <label>{original || emergency ? 'Lý do bắt buộc (5–500 ký tự)' : 'Ghi chú (tùy chọn, 5–500 ký tự)'}
      <textarea className="mt-1 block w-full rounded border border-border-divider p-2" maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
    </label>
    <div className="flex flex-wrap gap-3">
      {!original && <Button variant="secondary" onClick={() => setOpen(false)}>Đóng</Button>}
      <Button data-testid="save-session" disabled={pending || !!timeError || !coachId || !slot.date || !validTimeRange ||
        !eligible.some(r => r.id === slot.roomId) || ((!!original || emergency || !!reason.trim()) && reason.trim().length < 5)}
        onClick={save}>{original ? 'Xác nhận hủy và xếp bù' : 'Lưu buổi học'}</Button>
    </div>
  </fieldset>
}
