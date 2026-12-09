import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { TextField } from '@/components/ui/TextField'
import { getRoom } from '@/features/catalog/api/catalogApi'
import { CatalogField, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { isOutdated } from '@/features/catalog/schemas/catalogRecords'
import { cancelClass, changeClassCoach, getClass, updateClass, type CoachOption } from '@/features/scheduling/api/classManagementApi'
import { RecordPanel } from '@/features/scheduling/components/SchedulingPanel'
import { parseClassSize } from '@/features/scheduling/schemas/classValidation'
import type { ClassDetail } from '@/features/scheduling/types/classManagement.types'
import { formatVndInput, parseVndInput } from '@/utils/currency'
import { Select } from '@/components/ui/Select'
import { Checkbox } from '@/components/ui/Checkbox'

export interface ClassPanelProps {
  classId: number
  onClose: () => void
  onSaved: (message: string) => void
  /** The page behind the panel no longer matches the server. */
  onOutdated: () => void
  onBusy: (busy: boolean) => void
}

type FormProps = Omit<ClassPanelProps, 'onBusy'> & { setBusy: (busy: boolean) => void; onReload: () => void }

/** Sends one write, but only if the fields the form was built from are still current. */
function useClassWrite(record: ClassDetail, watched: readonly (keyof ClassDetail)[], onOutdated: () => void,
  setBusy: (busy: boolean) => void) {
  const [stale, setStale] = useState(false)
  const mutation = useCatalogMutation()
  useEffect(() => { setBusy(mutation.pending) }, [mutation.pending, setBusy])

  function save(write: () => Promise<unknown>, done: () => void) {
    void mutation.run(async () => {
      try {
        const latest = await getClass(record.id)
        if (watched.some((field) => latest[field] !== record[field])) {
          setStale(true)
          onOutdated()
          return
        }
        await write()
        done()
      } catch (failure) {
        if (isOutdated(failure)) onOutdated()
        throw failure
      }
    })
  }

  return { ...mutation, stale, save }
}

function useClassRecord(classId: number) {
  return useCallback((signal: AbortSignal) => getClass(classId, signal), [classId])
}

/** Draft: name, price and size. Open: size increase only. */
export function EditClassPanel(props: ClassPanelProps) {
  const load = useCallback(async (signal: AbortSignal) => {
    const record = await getClass(props.classId, signal)
    return { record, room: await getRoom(record.roomId, signal) }
  }, [props.classId])
  return (
    <RecordPanel load={load} onClose={props.onClose} onBusy={props.onBusy} onOutdated={props.onOutdated}
      title={(data) => !data ? 'Sửa lớp học' : data.record.status === 'DRAFT' ? 'Sửa lớp nháp' : 'Tăng sức chứa'}>
      {({ record, room }, { reload, setBusy }) => (
        <EditClassForm {...props} record={record} roomCapacity={room.capacity} onReload={reload} setBusy={setBusy} />
      )}
    </RecordPanel>
  )
}

function EditClassForm({ record, roomCapacity, onReload, onClose, onSaved, onOutdated, setBusy }: FormProps & {
  record: ClassDetail
  roomCapacity: number
}) {
  const draft = record.status === 'DRAFT'
  const editable = draft || record.status === 'OPEN'
  const [name, setName] = useState(record.name)
  const [price, setPrice] = useState(formatVndInput(String(record.price)))
  const [size, setSize] = useState(String(record.maxStudents))
  const [errors, setErrors] = useState<{ name?: string; price?: string; size?: string }>({})
  const write = useClassWrite(record, ['name', 'price', 'maxStudents', 'status'], onOutdated, setBusy)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const maxStudents = parseClassSize(size)
    const amount = parseVndInput(price)
    const next = {
      name: draft && !name.trim() ? 'Nhập tên lớp.' : undefined,
      price: draft && !Number.isSafeInteger(amount) ? 'Nhập học phí, 0 là lớp miễn phí.' : undefined,
      size: maxStudents === null ? 'Sĩ số phải là số nguyên dương.'
        : maxStudents > roomCapacity ? `Sĩ số vượt sức chứa phòng (tối đa ${roomCapacity} người).`
          : !draft && maxStudents <= record.maxStudents ? `Nhập sĩ số lớn hơn ${record.maxStudents}.` : undefined,
    }
    setErrors(next)
    if (next.name || next.price || next.size || maxStudents === null) return
    write.save(
      () => updateClass(record.id, draft ? { name: name.trim(), price: amount, maxStudents } : { maxStudents }),
      () => onSaved(draft ? 'Đã cập nhật lớp' : 'Đã tăng sức chứa lớp'),
    )
  }

  return (
    <>
      {!editable ? (
        <InlineBanner variant="warning" title="Lớp không còn sửa được"
          description="Trạng thái lớp đã thay đổi. Đóng bảng này để xem dữ liệu mới nhất." />
      ) : (
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <CatalogWriteError message={write.error} />
          {write.stale && <CatalogStaleRecord onReload={onReload} />}
          {draft && (
            <>
              <TextField label="Tên lớp" required maxLength={150} value={name} error={errors.name}
                onChange={(event) => setName(event.target.value)} />
              <TextField label="Học phí (₫)" required inputMode="numeric" value={price} error={errors.price}
                onChange={(event) => setPrice(formatVndInput(event.target.value))} />
            </>
          )}
          <TextField label="Sĩ số tối đa" required inputMode="numeric" value={size} error={errors.size}
            onChange={(event) => setSize(event.target.value)} />
          <p className="text-xs text-text-muted">
            Phòng {record.roomName} chứa tối đa {roomCapacity} người. Đã giữ {record.enrolledCount} chỗ.
            {draft ? '' : ' Sau khi mở đăng ký, lớp không sửa được giá và không giảm được sĩ số.'}
          </p>
          <CatalogFormActions pending={write.pending} blocked={write.stale} submitLabel="Lưu" onCancel={onClose} />
        </form>
      )}
    </>
  )
}

export function ChangeCoachPanel({ coaches, coachesError, onRetryCoaches, ...props }: ClassPanelProps & {
  coaches?: CoachOption[]
  coachesError?: string
  onRetryCoaches: () => void
}) {
  const load = useClassRecord(props.classId)
  return (
    <RecordPanel load={load} onClose={props.onClose} onBusy={props.onBusy} onOutdated={props.onOutdated}
      title={() => 'Đổi Huấn luyện viên'}>
      {(record, { reload, setBusy }) => (
        <ChangeCoachForm {...props} record={record} onReload={reload} setBusy={setBusy} coaches={coaches}
          coachesError={coachesError} onRetryCoaches={onRetryCoaches} />
      )}
    </RecordPanel>
  )
}

function ChangeCoachForm({ record, coaches, coachesError, onRetryCoaches, onReload, onClose, onSaved, onOutdated, setBusy }: FormProps & {
  record: ClassDetail
  coaches?: CoachOption[]
  coachesError?: string
  onRetryCoaches: () => void
}) {
  const [coachId, setCoachId] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<{ coach?: string; reason?: string }>({})
  const write = useClassWrite(record, ['coachId', 'status'], onOutdated, setBusy)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = {
      coach: coachId ? undefined : 'Chọn Huấn luyện viên mới.',
      reason: reason.trim() ? undefined : 'Nhập lý do đổi Huấn luyện viên.',
    }
    setErrors(next)
    if (next.coach || next.reason) return
    write.save(() => changeClassCoach(record.id, Number(coachId), reason.trim()),
      () => onSaved('Đã đổi Huấn luyện viên'))
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <CatalogWriteError message={write.error} />
      {write.stale && <CatalogStaleRecord onReload={onReload} />}
      {coachesError && (
        <InlineBanner variant="error" title="Không tải được danh sách Huấn luyện viên" description={coachesError}
          actionLabel="Thử lại" onAction={onRetryCoaches} />
      )}
      <p className="text-sm text-text-secondary">Đang phụ trách: {record.coachName}</p>
      <CatalogField label="Huấn luyện viên mới" required error={errors.coach}>
        {(field) => (
          <Select {...field} value={coachId} onChange={(event) => setCoachId(event.target.value)}>
            <option value="">{coaches ? 'Chọn Huấn luyện viên' : 'Đang tải…'}</option>
            {coaches?.filter((coach) => coach.id !== record.coachId)
              .map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
          </Select>
        )}
      </CatalogField>
      <CatalogField label="Lý do" required error={errors.reason}
        hint="Áp dụng cho các buổi chưa diễn ra, trừ buổi đã có người dạy thay.">
        {(field) => <textarea {...field} rows={3} maxLength={1000} value={reason}
          onChange={(event) => setReason(event.target.value)} />}
      </CatalogField>
      <CatalogFormActions pending={write.pending} blocked={write.stale} submitLabel="Đổi HLV" onCancel={onClose} />
    </form>
  )
}

export function CancelClassPanel(props: ClassPanelProps) {
  const load = useClassRecord(props.classId)
  return (
    <RecordPanel load={load} onClose={props.onClose} onBusy={props.onBusy} onOutdated={props.onOutdated}
      title={(record) => record ? `Hủy lớp ${record.name}` : 'Hủy lớp'}>
      {(record, { reload, setBusy }) => <CancelClassForm {...props} record={record} onReload={reload} setBusy={setBusy} />}
    </RecordPanel>
  )
}

function CancelClassForm({ record, onReload, onClose, onSaved, onOutdated, setBusy }: FormProps & {
  record: ClassDetail
}) {
  const [reason, setReason] = useState('')
  const [emergency, setEmergency] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [errors, setErrors] = useState<{ reason?: string; confirmed?: string }>({})
  const write = useClassWrite(record, ['status'], onOutdated, setBusy)
  const paid = record.roster.length
  const pendingPayment = Math.max(0, record.enrolledCount - paid)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = {
      reason: reason.trim().length < 5 ? 'Lý do hủy cần từ 5 đến 500 ký tự.' : undefined,
      confirmed: confirmed ? undefined : 'Xác nhận hủy toàn bộ lớp trước khi tiếp tục.',
    }
    setErrors(next)
    if (next.reason || next.confirmed) return
    write.save(() => cancelClass(record.id, reason.trim(), emergency), () => onSaved('Đã hủy lớp'))
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <CatalogWriteError message={write.error} />
      {write.stale && <CatalogStaleRecord onReload={onReload} />}
      <InlineBanner variant="warning" title={`${paid} học viên đã đăng ký · ${pendingPayment} đang chờ thanh toán`}
        description={record.price === 0
          ? 'Toàn bộ buổi học và đăng ký sẽ bị hủy. Học viên nhận thông báo. Không thể hoàn tác.'
          : 'Đơn đang chờ thanh toán bị hủy. Học viên đã trả tiền được chọn chuyển lớp hoặc hoàn tiền. Không thể hoàn tác.'} />
      <CatalogField label="Lý do hủy" required error={errors.reason} hint="Học viên đọc được lý do này.">
        {(field) => <textarea {...field} rows={3} maxLength={500} value={reason}
          onChange={(event) => setReason(event.target.value)} />}
      </CatalogField>
      <label className="flex items-start gap-3 text-sm text-text-secondary">
        <Checkbox className="mt-1 size-4 accent-brand-orange" checked={emergency}
 onChange={(event) => setEmergency(event.target.checked)} />
        Hủy khẩn cấp (khi đã quá sát giờ khai giảng để hủy thông thường)
      </label>
      <label className="flex items-start gap-3 text-sm text-text-primary">
        <Checkbox className="mt-1 size-4 accent-brand-orange" checked={confirmed}
 aria-invalid={Boolean(errors.confirmed)} onChange={(event) => setConfirmed(event.target.checked)} />
        Tôi xác nhận hủy toàn bộ lớp này
      </label>
      {errors.confirmed && <p role="alert" className="text-xs text-status-danger">{errors.confirmed}</p>}
      <CatalogFormActions pending={write.pending} blocked={write.stale} submitLabel="Hủy lớp" onCancel={onClose} />
    </form>
  )
}
