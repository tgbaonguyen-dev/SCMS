import { TicketImagePicker } from '@/features/support/components/TicketImages'
import type { TicketImage } from '@/features/support/types/support.types'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { canAccessPortalRoute } from '@/config/portalAccess'
import { USER_ROLE, type AuthUser } from '@/features/auth/types/auth.types'
import { getRoom, listAll, listRooms } from '@/features/catalog/api/catalogApi'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { ApiError } from '@/lib/http/httpClient'
import { createSupportTicketApi, type BackendSupportTicketDto } from '../api/supportApi'
import { Select } from '@/components/ui/Select'

/** Limits mirror the backend validator (CreateSupportTicketRequestValidator). */
const TITLE_MAX_LENGTH = 150
const CONTENT_MAX_LENGTH = 2000

const facilityAccess = {
  role: USER_ROLE.Coach,
  directAccess: [USER_ROLE.Receptionist, USER_ROLE.Manager],
  permission: 'ticket.facility',
} as const

interface FacilityReportContext {
  roomName: string
  equipmentName?: string
  content: string
}

export interface ReportFacilityIssueModalProps {
  /** Use the current portal role and permissions when mounting the dialog. */
  role: AuthUser['role']
  permissions: unknown
  /** The caller decides whether staff enter a title or use an approved title builder. */
  titlePolicy: 'manual' | ((context: FacilityReportContext) => string)
  onClose: () => void
  onSubmitted: (ticket: BackendSupportTicketDto) => void
}

export function ReportFacilityIssueModal(props: ReportFacilityIssueModalProps) {
  if (!canAccessPortalRoute(facilityAccess, props.role, props.permissions)) return null
  return <FacilityReportForm {...props} />
}

function FacilityReportForm({
  titlePolicy, onClose, onSubmitted,
}: ReportFacilityIssueModalProps) {
  const [roomId, setRoomId] = useState('')
  const [equipmentId, setEquipmentId] = useState('')
  const [images, setImages] = useState<TicketImage[]>([])
  const [reading, setReading] = useState(false)
  const [titleInput, setTitleInput] = useState('')
  const [description, setDescription] = useState('')
  const [submission, setSubmission] = useState<'idle' | 'pending' | 'sent'>('idle')
  const submitting = submission === 'pending'
  const [error, setError] = useState('')
  const submissionLock = useRef<typeof submission>('idle')
  const id = useId()

  useEffect(() => {
    const opener = document.activeElement
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const roomsQuery = useManagementQuery(loadRooms, { auxiliary: true })
  const loadRoom = useCallback((signal: AbortSignal) => getRoom(Number(roomId), signal), [roomId])
  const roomQuery = useManagementQuery(roomId ? loadRoom : undefined, { auxiliary: true })
  const rooms = roomsQuery.resource.status === 'ready' ? roomsQuery.resource.data : []
  const room = roomQuery.resource.status === 'ready' ? roomQuery.resource.data : undefined
  const equipment = room?.equipments.find((item) => String(item.equipmentId) === equipmentId)

  function close() {
    if (submissionLock.current !== 'pending') onClose()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submissionLock.current !== 'idle' || !room) return
    setError('')
    if (!equipment) {
      setError('Vui lòng chọn thiết bị thuộc phòng này.')
      return
    }
    const content = description.trim()
    if (!content || content.length > CONTENT_MAX_LENGTH) {
      setError(`Nhập mô tả từ 1 đến ${CONTENT_MAX_LENGTH.toLocaleString('vi-VN')} ký tự.`)
      return
    }
    const title = (titlePolicy === 'manual' ? titleInput : titlePolicy({
      roomName: room.name, equipmentName: equipment?.equipmentName, content,
    })).trim()
    if (!title || title.length > TITLE_MAX_LENGTH) {
      setError(`Tiêu đề phiếu phải có từ 1 đến ${TITLE_MAX_LENGTH} ký tự.`)
      return
    }

    submissionLock.current = 'pending'
    setSubmission('pending')
    let ticket: BackendSupportTicketDto
    try {
      ticket = await createSupportTicketApi({
      images,
        category: 'FACILITY', title, content, roomId: room.id, equipmentId: equipment.equipmentId,
      })
    } catch (error) {
      setError(error instanceof ApiError
        ? Object.values(error.fieldErrors ?? {}).flat().join(' ') || error.message
        : 'Vui lòng thử gửi lại.')
      submissionLock.current = 'idle'
      setSubmission('idle')
      return
    }
    submissionLock.current = 'sent'
    setSubmission('sent')
    onSubmitted(ticket)
  }

  return (
    <ManagementDialog title="Báo hỏng thiết bị" onClose={close} compact>
      <form className="space-y-4" onSubmit={(event) => void submit(event)} aria-busy={submitting}>
        <p className="text-[13px] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc · Phiếu sẽ chuyển thẳng cho
          Lễ tân và Quản lý.
        </p>
        <div className="grid gap-2">
          <label className="text-sm" htmlFor={`${id}-room`}>Phòng tập *</label>
          <Select id={`${id}-room`} className={managementControl} required value={roomId}
            disabled={submitting || rooms.length === 0} onChange={(event) => {
              setRoomId(event.target.value)
              setEquipmentId('')
              setError('')
            }}>
            <option value="">{roomsQuery.resource.status === 'loading' ? 'Đang tải phòng…'
              : roomsQuery.resource.status === 'ready' && !rooms.length ? 'Chưa có phòng' : 'Chọn phòng'}</option>
            {rooms.map((item) => <option key={item.id} value={item.id}>
              {item.name}{item.location ? ` (${item.location})` : ''}
            </option>)}
          </Select>
        </div>
        {roomsQuery.resource.status === 'error' &&
          <InlineBanner variant="error" title="Không tải được danh sách phòng" description={roomsQuery.resource.message}
            actionLabel="Thử lại" onAction={roomsQuery.retry} />}
        <div className="grid gap-2">
          <label className="text-sm" htmlFor={`${id}-equipment`}>Thiết bị gặp sự cố *</label>
          <Select id={`${id}-equipment`} className={managementControl} required
            value={equipmentId} disabled={submitting || !room?.equipments.length}
            onChange={(event) => setEquipmentId(event.target.value)}>
            <option value="">{roomQuery.resource.status === 'loading' ? 'Đang tải thiết bị…'
              : room && !room.equipments.length ? 'Phòng chưa có thiết bị' : 'Chọn thiết bị'}</option>
            {room?.equipments.map((item) => <option key={item.equipmentId} value={item.equipmentId}>
              {item.equipmentName} ({item.totalQty} {item.unit})
            </option>)}
          </Select>
        </div>
        {roomQuery.resource.status === 'error' &&
          <InlineBanner variant="error" title="Không tải được chi tiết phòng" description={roomQuery.resource.message}
            actionLabel="Thử lại" onAction={roomQuery.retry} />}
        {titlePolicy === 'manual' && (
          <TextField label={`Tiêu đề (${titleInput.length}/${TITLE_MAX_LENGTH})`} required disabled={submitting} maxLength={TITLE_MAX_LENGTH}
            value={titleInput} onChange={(event) => setTitleInput(event.target.value)} />
        )}
        <div className="grid gap-2">
          <label className="text-sm" htmlFor={`${id}-description`}>
            Mô tả tình trạng hư hỏng * ({description.length}/{CONTENT_MAX_LENGTH})
          </label>
          <textarea id={`${id}-description`} className={managementControl} required disabled={submitting} rows={4}
            maxLength={CONTENT_MAX_LENGTH} value={description} onChange={(event) => setDescription(event.target.value)} />
        </div>
        <fieldset disabled={reading || submitting} className="min-w-0">
          <TicketImagePicker images={images} onChange={setImages} onReading={setReading} />
        </fieldset>
        {error && <InlineBanner variant="error" title="Không thể gửi báo hỏng" description={error} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" isLoading={submitting}
            disabled={reading || submission === 'sent' || !room || !equipment}>
            {submission === 'sent' ? 'Đã gửi báo hỏng' : 'Gửi báo hỏng'}
          </Button>
          <Button variant="secondary" disabled={submitting} onClick={close}>Hủy</Button>
        </div>
      </form>
    </ManagementDialog>
  )
}
