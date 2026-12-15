import { AddSession } from './AddSession'
import { SlotPicker } from './SlotPicker'
import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementFilters } from '@/components/management/ManagementTable'
import { cancelAffectedSession, rescheduleAffectedSession } from '@/features/catalog/api/closureApi'
import { CatalogField, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { isOutdated } from '@/features/catalog/schemas/catalogRecords'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import {
  getClass,
  getEligibleRooms,
  substituteSessionCoach,
  type CoachOption,
} from '@/features/scheduling/api/classManagementApi'
import { DateTextField, TimeTextField } from '@/features/scheduling/components/ScheduleFields'
import { RecordPanel } from '@/features/scheduling/components/SchedulingPanel'
import { sessionDurationError, shiftedEndTime } from '@/features/scheduling/schemas/classValidation'
import type { ClassDetail, ClassSession } from '@/features/scheduling/types/classManagement.types'
import { formatSessionSlot } from '@/features/scheduling/utils/classSchedule'
import {
  formatDateVn,
  formatTimeVn,
  timeToMinutes,
  vnDateTimeToIso,
  vnDisplayToIsoDate,
} from '@/utils/date'
import { getEnumMeta, SESSION_STATUS_META } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'

type Action = 'makeup' | 'reschedule' | 'substitute' | 'cancel'

interface SessionPanelProps {
  classId: number
  sessionId: number
  coaches?: CoachOption[]
  coachesError?: string
  onRetryCoaches: () => void
  onClose: () => void
  onSaved: (message: string) => void
  /** The calendar behind the panel no longer matches the server. */
  onOutdated: () => void
  /** A write is running: the page must not open another session. */
  onBusy: (busy: boolean) => void
}

/**
 * Session and class come from one read keyed to this opening, so the form, the selected session
 * and the write payload always describe the same session.
 */
export function SessionPanel(props: SessionPanelProps) {
  const load = useCallback((signal: AbortSignal) => getClass(props.classId, signal), [props.classId])
  return (
    <RecordPanel load={load} onClose={props.onClose} onBusy={props.onBusy} onOutdated={props.onOutdated}
      title={(record) => {
        const session = record?.sessions.find((item) => item.id === props.sessionId)
        return record && session ? `${record.name} · Buổi ${session.seqNo}` : 'Buổi học'
      }}>
      {(record, { reload, setBusy }) => <SessionActions {...props} record={record} onReload={reload} setBusy={setBusy} />}
    </RecordPanel>
  )
}

interface ActionProps extends Omit<SessionPanelProps, 'onBusy'> {
  record: ClassDetail
  session: ClassSession
  onReload: () => void
  setBusy: (busy: boolean) => void
}

function SessionActions({ record, onReload, setBusy, ...props }: Omit<SessionPanelProps, 'onBusy'> & {
  record: ClassDetail
  onReload: () => void
  setBusy: (busy: boolean) => void
}) {
  const session = record.sessions.find((item) => item.id === props.sessionId)
  const [action, setAction] = useState<Action>('reschedule')
  const [busy, setLocalBusy] = useState(false)
  const [openedAt] = useState(() => Date.now())
  const report = useCallback((value: boolean) => { setLocalBusy(value); setBusy(value) }, [setBusy])

  if (!session) {
    return (
      <InlineBanner variant="warning" title="Không còn buổi học này"
        description="Dữ liệu đã thay đổi. Đóng bảng này để xem lịch mới nhất." />
    )
  }

  const status = getEnumMeta(SESSION_STATUS_META, session.status)
  const changeable = session.status === 'SCHEDULED' && Date.parse(session.startsAt) > openedAt
  const common: ActionProps = { ...props, record, session, onReload, setBusy: report }

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {[
          ['Thời gian', formatSessionSlot(session.startsAt, session.endsAt)],
          ['Trạng thái', status.label],
          ['Phòng', session.roomName],
          ['Huấn luyện viên', session.isSubstitute ? `${session.coachName} (dạy thay)` : session.coachName],
          ['Khóa học', record.courseName],
          ['Học viên đã đăng ký', `${record.roster.length} / ${record.maxStudents}`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-text-muted">{label}</dt>
            <dd className="break-words text-text-primary">{value}</dd>
          </div>
        ))}
      </dl>
      {session.cancelReason && <InlineBanner variant="warning" title="Lý do hủy" description={session.cancelReason} />}
      {!changeable ? (
        <p className="text-sm text-text-muted">Buổi đã diễn ra hoặc không còn ở trạng thái đã lên lịch nên không thể thay đổi.</p>
      ) : (
        <>
          <ManagementFilters<Action> label="Thao tác với buổi học" value={action}
            onChange={(next) => { if (!busy) setAction(next) }} options={[
              { value: 'reschedule', label: 'Dời buổi' },
              { value: 'substitute', label: 'Dạy thay' },
              { value: 'cancel', label: 'Hủy buổi' },
              { value: 'makeup', label: 'Hủy và xếp lịch bù' },
            ]} />
          {action === 'reschedule' && <RescheduleForm {...common} />}
          {action === 'substitute' && <SubstituteForm {...common} />}
          {action === 'makeup' && <AddSession record={record} original={session} coaches={props.coaches} onSaved={props.onSaved} onBusy={report} />}
          {action === 'cancel' && <CancelSessionForm {...common} />}
        </>
      )}
    </div>
  )
}

function useSessionWrite({ record, session, onOutdated, onSaved, setBusy }: ActionProps) {
  const [stale, setStale] = useState(false)
  const mutation = useCatalogMutation()

  function save(write: () => Promise<unknown>, message: string) {
    void mutation.run(async () => {
      setBusy(true)
      try {
        const latest = (await getClass(record.id)).sessions.find((item) => item.id === session.id)
        const watched = ['startsAt', 'endsAt', 'roomId', 'coachId', 'status'] as const
        if (!latest || watched.some((field) => latest[field] !== session[field])) {
          setStale(true)
          onOutdated()
          return
        }
        await write()
        onSaved(message)
      } catch (failure) {
        if (isOutdated(failure)) onOutdated()
        throw failure
      } finally {
        setBusy(false)
      }
    })
  }

  return { ...mutation, stale, save }
}

function EmergencyField({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 text-sm text-text-secondary">
      <Checkbox className="mt-1 size-4 accent-brand-orange" checked={checked}
 onChange={(event) => onChange(event.target.checked)} />
      Cho phép thay đổi sát giờ. Vẫn kiểm tra sức chứa, bộ môn và trùng lịch.
    </label>
  )
}

function RescheduleForm(props: ActionProps) {
  const { record, session, onClose, onReload } = props
  const initial = {
    date: formatDateVn(session.startsAt),
    start: formatTimeVn(session.startsAt),
    end: formatTimeVn(session.endsAt),
    roomId: String(session.roomId),
  }
  const [draft, setDraft] = useState(initial)
  const [emergency, setEmergency] = useState(false)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Partial<Record<'date' | 'start' | 'end' | 'roomId' | 'reason' | 'form', string>>>({})
  const write = useSessionWrite(props)

  const loadRooms = useCallback((signal: AbortSignal) => getEligibleRooms(record.courseId, record.maxStudents, signal),
    [record.courseId, record.maxStudents])
  const rooms = useManagementQuery(loadRooms, { auxiliary: true })
  const roomList = rooms.resource.status === 'ready' ? rooms.resource.data : undefined
  const room = roomList?.find((item) => String(item.id) === draft.roomId)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const date = vnDisplayToIsoDate(draft.date)
    const startsAt = date ? vnDateTimeToIso(date, draft.start) : null
    const endsAt = date ? vnDateTimeToIso(date, draft.end) : null
    const text = reason.trim()
    const unchanged = (Object.keys(initial) as (keyof typeof initial)[]).every((key) => draft[key] === initial[key])
    const next = {
      date: date ? undefined : 'Nhập ngày theo định dạng dd/mm/yyyy.',
      start: timeToMinutes(draft.start) === null ? 'Nhập giờ dạng HH:mm (24 giờ).'
        : startsAt && Date.parse(startsAt) <= Date.now() ? 'Thời điểm mới phải ở tương lai.' : undefined,
      end: timeToMinutes(draft.end) === null ? 'Nhập giờ dạng HH:mm (24 giờ).'
        : sessionDurationError(draft.start, draft.end),
      roomId: room ? undefined : 'Chọn phòng.',
      reason: emergency && !text ? 'Nhập lý do khi dời khẩn cấp.'
        : text && text.length < 5 ? 'Lý do cần từ 5 ký tự.' : undefined,
      form: unchanged ? 'Chưa có thay đổi nào về thời gian hoặc phòng.' : undefined,
    }
    setErrors(next)
    if (Object.values(next).some(Boolean) || !startsAt || !endsAt || !room) return
    write.save(() => rescheduleAffectedSession(session.id, {
      newStartsAt: startsAt, newEndsAt: endsAt, newRoomId: room.id, isEmergency: emergency, reason: text,
    }), 'Đã dời buổi học')
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Dời buổi học">
      <CatalogWriteError message={write.error} />
      {write.stale && <CatalogStaleRecord onReload={onReload} />}
      {errors.form && <p role="alert" className="text-xs text-status-danger">{errors.form}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <DateTextField label="Ngày mới" required value={draft.date} error={errors.date}
          onChange={(date) => setDraft({ ...draft, date, roomId: '' })} />
        <TimeTextField label="Giờ bắt đầu" required value={draft.start} error={errors.start}
          onChange={(start) => setDraft({ ...draft, start, end: shiftedEndTime(start, session), roomId: '' })} />
        <TimeTextField label="Giờ kết thúc" required value={draft.end} error={errors.end}
          onChange={(end) => setDraft({ ...draft, end, roomId: '' })} />
      </div>
      {roomList && <SlotPicker classId={record.id} rooms={roomList} coachId={session.coachId} excludeId={session.id}
        value={{...draft, date:vnDisplayToIsoDate(draft.date) ?? '', roomId:Number(draft.roomId)}}
        onChange={slot => setDraft({...draft, date:formatDateVn(slot.date),roomId:String(slot.roomId)})} />}
      <CatalogField label="Phòng" required error={errors.roomId}>
        {(field) => (
          <Select {...field} value={room ? draft.roomId : ''} disabled={!roomList}
            onChange={(event) => setDraft({ ...draft, roomId: event.target.value })}>
            <option value="">{roomList ? 'Chọn phòng' : 'Đang tải phòng…'}</option>
            {roomList?.map((item) => <option key={item.id} value={item.id}>{item.name} (tối đa {item.capacity})</option>)}
          </Select>
        )}
      </CatalogField>
      {rooms.resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được danh sách phòng" description={rooms.resource.message}
          actionLabel="Thử lại" onAction={rooms.retry} />
      )}
      <EmergencyField checked={emergency} onChange={setEmergency} />
      <CatalogField label="Lý do" required={emergency} error={errors.reason}>
        {(field) => <textarea {...field} rows={2} maxLength={500} value={reason}
          onChange={(event) => setReason(event.target.value)} />}
      </CatalogField>
      <CatalogFormActions pending={write.pending} blocked={write.stale || !roomList} submitLabel="Dời buổi" onCancel={onClose} />
    </form>
  )
}

function SubstituteForm(props: ActionProps) {
  const { record, session, coaches, coachesError, onRetryCoaches, onClose, onReload } = props
  const [coachId, setCoachId] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<{ coach?: string; reason?: string }>({})
  const write = useSessionWrite(props)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = {
      coach: coachId ? undefined : 'Chọn Huấn luyện viên dạy thay.',
      reason: reason.trim() ? undefined : 'Nhập lý do dạy thay.',
    }
    setErrors(next)
    if (next.coach || next.reason) return
    write.save(() => substituteSessionCoach(session.id, Number(coachId), reason.trim()), 'Đã gán Huấn luyện viên dạy thay')
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Gán dạy thay">
      <CatalogWriteError message={write.error} />
      {write.stale && <CatalogStaleRecord onReload={onReload} />}
      {coachesError && (
        <InlineBanner variant="error" title="Không tải được danh sách Huấn luyện viên" description={coachesError}
          actionLabel="Thử lại" onAction={onRetryCoaches} />
      )}
      <CatalogField label="Huấn luyện viên dạy thay" required error={errors.coach}
        hint={`Chỉ hiển thị HLV chính và HLV đã được gán môn của lớp. Huấn luyện viên phụ trách lớp: ${record.coachName}.`}>
        {(field) => (
          <Select {...field} value={coachId} onChange={(event) => setCoachId(event.target.value)}>
            <option value="">{coaches ? 'Chọn Huấn luyện viên' : 'Đang tải…'}</option>
            {coaches?.filter((coach) => coach.id !== session.coachId && (coach.id === record.coachId || coach.sportIds.includes(record.sportId)))
              .map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
          </Select>
        )}
      </CatalogField>
      <CatalogField label="Lý do" required error={errors.reason}>
        {(field) => <textarea {...field} rows={2} maxLength={1000} value={reason}
          onChange={(event) => setReason(event.target.value)} />}
      </CatalogField>
      <CatalogFormActions pending={write.pending} blocked={write.stale} submitLabel="Gán dạy thay" onCancel={onClose} />
    </form>
  )
}

function CancelSessionForm(props: ActionProps) {
  const { session, onClose, onReload } = props
  const last = props.record.sessions.every(s => s.id === session.id || s.status === 'CANCELLED' || s.status === 'COMPLETED')
  const [reason, setReason] = useState('')
  const [emergency, setEmergency] = useState(false)
  const [error, setError] = useState<string>()
  const write = useSessionWrite(props)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = reason.trim()
    setError(text.length < 5 ? 'Lý do hủy cần từ 5 đến 500 ký tự.' : undefined)
    if (text.length < 5) return
    write.save(() => cancelAffectedSession(session.id, { reason: text, isEmergency: emergency }), 'Đã hủy buổi học')
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-label="Hủy buổi học">
      <CatalogWriteError message={write.error} />
      {write.stale && <CatalogStaleRecord onReload={onReload} />}
      {last && <InlineBanner variant="warning" title="Đây là buổi còn lại cuối cùng"
        description="Lớp có thể kết thúc sau khi hủy. Chọn Hủy và xếp lịch bù ngay nếu cần tiếp tục học." />}
      <InlineBanner variant="warning" title="Chỉ hủy buổi này, không thể hoàn tác"
        description="Không có buổi học bù và không hoàn tiền. Học viên và Huấn luyện viên nhận thông báo kèm lý do." />
      <CatalogField label="Lý do hủy" required error={error}>
        {(field) => <textarea {...field} rows={2} maxLength={500} value={reason}
          onChange={(event) => setReason(event.target.value)} />}
      </CatalogField>
      <EmergencyField checked={emergency} onChange={setEmergency} />
      <CatalogFormActions pending={write.pending} blocked={write.stale} submitLabel={last ? 'Hủy và kết thúc lớp' : 'Xác nhận hủy buổi'} onCancel={onClose} />
    </form>
  )
}
