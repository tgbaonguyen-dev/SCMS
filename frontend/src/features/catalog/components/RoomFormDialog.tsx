import { useCallback, useState, type ChangeEvent, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Skeleton } from '@/components/ui/Skeleton'
import { TextField } from '@/components/ui/TextField'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { ApiError } from '@/lib/http/httpClient'
import { IMAGE_UPLOAD_ACCEPT, uploadImageApi } from '@/lib/uploads/imageUpload'
import { createRoom, getRoom, listAll, listSports, updateRoom } from '../api/catalogApi'
import { useCatalogMutation } from '../hooks/useCatalogMutation'
import { isOutdated, sameRoomContent } from '../schemas/catalogRecords'
import { validateRoom, type FieldErrors, type RoomDraft } from '../schemas/catalogValidation'
import type { RoomDetailDto, RoomListItemDto } from '../types/catalog.types'
import { CatalogField, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from './CatalogControls'
import { CatalogRecordDialog } from './CatalogRecordDialog'
import { Checkbox } from '@/components/ui/Checkbox'

interface RoomFormProps {
  onClose: () => void
  onSaved: (saved: RoomDetailDto) => void
  /** The list behind the dialog no longer matches the server. */
  onOutdated: () => void
}

/** Create when `roomId` is absent; otherwise edit, starting from the room's latest detail. */
export function RoomFormDialog({ roomId, ...props }: RoomFormProps & { roomId?: number }) {
  return roomId === undefined ? <RoomForm {...props} /> : <RoomEditDialog roomId={roomId} {...props} />
}

function RoomEditDialog({ roomId, ...props }: RoomFormProps & { roomId: number }) {
  const load = useCallback((signal: AbortSignal) => getRoom(roomId, signal), [roomId])
  return (
    <CatalogRecordDialog title="Sửa phòng" load={load} onClose={props.onClose} onOutdated={props.onOutdated}>
      {(room, reload) => <RoomForm room={room} onReload={reload} {...props} />}
    </CatalogRecordDialog>
  )
}

function RoomForm({ room, onReload, onClose, onSaved, onOutdated }: RoomFormProps & {
  room?: RoomListItemDto
  onReload?: () => void
}) {
  const [stale, setStale] = useState(false)
  const [draft, setDraft] = useState<RoomDraft>({
    name: room?.name ?? '',
    roomType: room?.roomType ?? '',
    capacity: room ? String(room.capacity) : '',
    areaM2: room?.areaM2 == null ? '' : String(room.areaM2),
    location: room?.location ?? '',
    description: room?.description ?? '',
    imageUrls: room?.imageUrls.join('\n') ?? '',
    sportIds: room?.sports.map((sport) => sport.id) ?? [],
    status: room?.status ?? 'ACTIVE',
  })
  const [errors, setErrors] = useState<FieldErrors<keyof RoomDraft>>({})
  const [uploadingImages, setUploadingImages] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const { pending, error, run } = useCatalogMutation()
  const loadSports = useCallback((signal: AbortSignal) => listAll(listSports, signal), [])
  const sports = useManagementQuery(loadSports, { auxiliary: true })
  const set = (patch: Partial<RoomDraft>) => setDraft((previous) => ({ ...previous, ...patch }))
  const close = () => { if (!pending && !uploadingImages) onClose() }

  async function handleRoomImagesUpload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length || uploadingImages || pending) return

    const existingUrls = draft.imageUrls.split('\n').map((url) => url.trim()).filter(Boolean)
    if (existingUrls.length + files.length > 10) {
      setUploadError('Phòng chỉ được gắn tối đa 10 ảnh.')
      return
    }

    setUploadError('')
    setUploadingImages(true)
    const uploadedUrls: string[] = []
    try {
      for (const file of files) {
        const uploaded = await uploadImageApi(file, 'rooms')
        uploadedUrls.push(uploaded.url)
      }
      if (uploadedUrls.length) {
        setDraft((previous) => {
          const currentUrls = previous.imageUrls.split('\n').map((url) => url.trim()).filter(Boolean)
          return { ...previous, imageUrls: [...currentUrls, ...uploadedUrls].join('\n') }
        })
        setErrors((prev) => ({ ...prev, imageUrls: undefined }))
      }
    } catch (failure) {
      if (uploadedUrls.length) {
        setDraft((previous) => {
          const currentUrls = previous.imageUrls.split('\n').map((url) => url.trim()).filter(Boolean)
          return { ...previous, imageUrls: [...currentUrls, ...uploadedUrls].join('\n') }
        })
      }
      setUploadError(
        failure instanceof ApiError ? failure.message : 'Không thể tải ảnh phòng lên.',
      )
    } finally {
      setUploadingImages(false)
    }
  }

  // Only ACTIVE sports can be newly assigned; ones already on the room stay selectable.
  const attached = new Set(room?.sports.map((sport) => sport.id))
  const options = sports.resource.status === 'ready'
    ? sports.resource.data.filter((sport) => sport.status === 'ACTIVE' || attached.has(sport.id))
    : []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (uploadingImages) return
    const result = validateRoom(draft, room?.imageUrls)
    setErrors(result.errors ?? {})
    if (!result.value) return
    const input = result.value
    void run(async () => {
      if (!room) {
        onSaved(await createRoom(input))
        return
      }
      try {
        // The PUT replaces every field and the sport list: stop if they changed since the form opened.
        const latest = await getRoom(room.id)
        if (!sameRoomContent(latest, room)) {
          setStale(true)
          onOutdated()
          return
        }
        onSaved(await updateRoom(room.id, { ...input, status: latest.status }))
      } catch (failure) {
        if (isOutdated(failure)) onOutdated()
        throw failure
      }
    })
  }

  return (
    <ManagementDialog title={room ? 'Sửa phòng' : 'Thêm phòng mới'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && onReload && <CatalogStaleRecord onReload={onReload} />}
        <TextField label="Tên phòng" required value={draft.name} maxLength={150} error={errors.name}
          onChange={(event) => set({ name: event.target.value })} />
        <TextField label="Loại phòng" required value={draft.roomType} maxLength={150} error={errors.roomType}
          onChange={(event) => set({ roomType: event.target.value })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Sức chứa" required inputMode="numeric" value={draft.capacity} error={errors.capacity}
            onChange={(event) => set({ capacity: event.target.value })} />
          <TextField label="Diện tích (m²)" inputMode="decimal" value={draft.areaM2} error={errors.areaM2}
            onChange={(event) => set({ areaM2: event.target.value })} />
        </div>
        <TextField label="Vị trí" value={draft.location} maxLength={150} error={errors.location}
          onChange={(event) => set({ location: event.target.value })} />
        <CatalogField label="Mô tả" error={errors.description}>
          {(field) => <textarea {...field} rows={3} maxLength={2000} value={draft.description}
            onChange={(event) => set({ description: event.target.value })} />}
        </CatalogField>
        <div className="flex flex-col gap-2">
          <CatalogField label="Đường dẫn ảnh" error={errors.imageUrls}
            hint="Mỗi dòng một đường dẫn hoặc tải ảnh trực tiếp (JPG/PNG/WEBP, tối đa 5 MB/ảnh, tối đa 10 ảnh).">
            {(field) => <textarea {...field} rows={3} value={draft.imageUrls}
              onChange={(event) => set({ imageUrls: event.target.value })} />}
          </CatalogField>
          <div className="flex flex-wrap items-center gap-3">
            <label
              className={`inline-flex h-[36px] items-center justify-center rounded-[4px] border border-border-strong bg-bg-elevated px-3 text-xs font-semibold uppercase tracking-[0.32px] text-text-primary transition-colors ${
                pending || uploadingImages
                  ? 'cursor-not-allowed opacity-60'
                  : 'cursor-pointer hover:border-brand-orange'
              }`}
            >
              {uploadingImages ? 'Đang tải ảnh…' : 'Tải ảnh phòng lên'}
              <input
                type="file"
                multiple
                accept={IMAGE_UPLOAD_ACCEPT}
                disabled={pending || uploadingImages}
                onChange={(event) => void handleRoomImagesUpload(event)}
                className="hidden"
              />
            </label>
          </div>
          {uploadError && <p role="alert" className="text-xs text-status-danger">{uploadError}</p>}
        </div>
        <fieldset aria-describedby={errors.sportIds ? 'scms-room-sports-error' : undefined} className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium">Môn phù hợp <span aria-hidden="true" className="text-brand-orange">*</span></legend>
          {sports.resource.status === 'loading' && (
            <div role="status" className="flex flex-wrap gap-x-5 gap-y-2">
              <span className="sr-only">Đang tải danh sách môn…</span>
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-5 w-24 rounded-[4px]" />
              ))}
            </div>
          )}
          {sports.resource.status === 'error' && (
            <InlineBanner variant="error" title="Không tải được danh sách môn" description={sports.resource.message}
              actionLabel="Thử lại" onAction={sports.retry} />
          )}
          {sports.resource.status === 'ready' && !options.length && (
            <p className="text-xs text-text-muted">Chưa có môn đang sử dụng. Hãy tạo môn học trước.</p>
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {options.map((sport) => (
              <label key={sport.id} className="flex items-center gap-2 text-sm">
                <Checkbox className="size-4 accent-brand-orange" checked={draft.sportIds.includes(sport.id)}
 onChange={(event) => set({ sportIds: event.target.checked
 ? [...draft.sportIds, sport.id]
 : draft.sportIds.filter((id) => id !== sport.id) })} />
                {sport.name}{sport.status !== 'ACTIVE' && ' (ngừng sử dụng)'}
              </label>
            ))}
          </div>
          {errors.sportIds && <p id="scms-room-sports-error" role="alert" className="text-xs text-status-danger">{errors.sportIds}</p>}
        </fieldset>
        <CatalogFormActions pending={pending || uploadingImages} blocked={stale} submitLabel={room ? 'Lưu' : 'Tạo phòng'} onCancel={close} />
      </form>
    </ManagementDialog>
  )
}
