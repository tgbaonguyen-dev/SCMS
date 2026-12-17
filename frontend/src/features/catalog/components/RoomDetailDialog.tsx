import { EQUIPMENT_GROUPS } from '@/utils/enumLabels'
import { useCallback, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { getRoom, listAll, listEquipment, replaceRoomEquipment } from '../api/catalogApi'
import { useCatalogMutation } from '../hooks/useCatalogMutation'
import { validateEquipmentLines, type EquipmentLineDraft, type EquipmentLineErrors } from '../schemas/catalogValidation'
import type { EquipmentDto, RoomClosureSummaryDto, RoomDetailDto, RoomEquipmentDto } from '../types/catalog.types'
import { CatalogField, CatalogWriteError } from './CatalogControls'
import { RoomImage } from './RoomImage'
import { Select } from '@/components/ui/Select'

const closureTypes: Record<RoomClosureSummaryDto['closureType'], string> = {
  MAINTENANCE: 'Bảo trì', EVENT: 'Sự kiện', OTHER: 'Khác',
}
const vietnamTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
})

type Line = EquipmentLineDraft & { name: string; unit: string }

const toLines = (equipments: RoomEquipmentDto[]): Line[] => equipments.map((item) => ({
  equipmentId: item.equipmentId,
  name: item.equipmentName,
  unit: item.unit,
  totalQty: String(item.totalQty),
  brokenQty: String(item.brokenQty),
}))

const signature = (equipments: RoomEquipmentDto[]) => JSON.stringify(equipments
  .map((item) => [item.equipmentId, item.totalQty, item.brokenQty])
  .sort((a, b) => a[0] - b[0]))

function EquipmentEditor({ room, catalog, onSaved, onBusy }: {
  room: RoomDetailDto
  catalog: EquipmentDto[]
  onSaved: () => void
  onBusy: (busy: boolean) => void
}) {
  const [stored, setStored] = useState(room.equipments)
  const [lines, setLines] = useState(() => toLines(room.equipments))
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [errors, setErrors] = useState<Record<number, EquipmentLineErrors>>({})
  const [confirmingRemoval, setConfirmingRemoval] = useState(false)
  const [stale, setStale] = useState(false)
  const { pending, error, run } = useCatalogMutation()

  const available = catalog.filter((item) => (!group || item.category === group) && item.name.toLowerCase().includes(search.trim().toLowerCase()) && !lines.some((line) => line.equipmentId === item.id))
  const removed = stored.filter((item) => !lines.some((line) => line.equipmentId === item.equipmentId))
  const changed = JSON.stringify(lines) !== JSON.stringify(toLines(stored))

  function edit(next: Line[]) {
    setLines(next)
    setConfirmingRemoval(false)
  }

  function add(choice: string) {
    const item = available.find((entry) => String(entry.id) === choice)
    if (!item) return
    edit([...lines, { equipmentId: item.id, name: item.name, unit: item.unit, totalQty: '1', brokenQty: '0' }])
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateEquipmentLines(lines)
    setErrors(result.errors)
    const items = result.items
    if (!items) return
    if (removed.length && !confirmingRemoval) {
      setConfirmingRemoval(true)
      return
    }
    onBusy(true)
    void run(async () => {
      // The PUT replaces the whole list, so never overwrite a list that changed since it was read.
      const latest = await getRoom(room.id)
      if (signature(latest.equipments) !== signature(stored)) {
        setStale(true)
        return
      }
      const saved = await replaceRoomEquipment(room.id, items)
      setStored(saved)
      setLines(toLines(saved))
      setConfirmingRemoval(false)
      onSaved()
    }).finally(() => onBusy(false))
  }

  if (stale) {
    return <InlineBanner variant="warning" title="Thiết bị của phòng vừa được thay đổi ở nơi khác"
      description="Thay đổi chưa được lưu. Đóng và mở lại chi tiết phòng để xem danh sách thiết bị mới nhất." />
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3">
      <CatalogWriteError message={error} />
      {lines.length > 0 && <h3 className="font-semibold">Thiết bị đã lắp</h3>}
      {!lines.length && <p className="text-sm text-text-muted">Phòng chưa có thiết bị.</p>}
      <ul className="flex flex-col gap-3">
        {lines.map((line) => (
          <li key={line.equipmentId} className="flex flex-wrap items-start gap-3 rounded border border-border-divider p-3">
            <p className="min-w-0 grow basis-[160px] text-sm font-semibold">
              {line.name}<span className="block text-xs font-normal text-text-muted">Đơn vị: {line.unit}</span>
            </p>
            {(['totalQty', 'brokenQty'] as const).map((key) => (
              <div key={key} className="w-28">
                <CatalogField label={key === 'totalQty' ? 'Tổng' : 'Đang hỏng'} error={errors[line.equipmentId]?.[key]}>
                  {(field) => <input {...field} inputMode="numeric" value={line[key]} disabled={pending}
                    aria-label={`${key === 'totalQty' ? 'Số lượng tổng' : 'Số đang hỏng'} của ${line.name}`}
                    onChange={(event) => edit(lines.map((entry) => entry.equipmentId === line.equipmentId
                      ? { ...entry, [key]: event.target.value } : entry))} />}
                </CatalogField>
              </div>
            ))}
            <Button variant="ghost" className="mt-6" disabled={pending} aria-label={`Bỏ ${line.name} khỏi phòng`}
              onClick={() => edit(lines.filter((entry) => entry.equipmentId !== line.equipmentId))}>Bỏ</Button>
          </li>
        ))}
      </ul>
      <h3 className="font-semibold">Thêm thiết bị</h3>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Tìm thiết bị để thêm" className={managementControl} placeholder="Tìm thiết bị để thêm" value={search} onChange={event => setSearch(event.target.value)} />
        <Select aria-label="Lọc nhóm thiết bị" className={managementControl} value={group} onChange={event => setGroup(event.target.value)}>
          <option value="">Tất cả nhóm</option>
          {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </Select>
        <div className="flex max-h-48 w-full flex-col gap-1 overflow-y-auto">
          {available.map(item => <button key={item.id} type="button" disabled={pending}
            className="rounded border border-border-divider px-3 py-2 text-left text-sm hover:border-brand-orange"
            onClick={() => add(String(item.id))}>+ {item.name} · {EQUIPMENT_GROUPS[item.category]}</button>)}
          {!available.length && <p>Không còn thiết bị phù hợp để thêm.</p>}
        </div>
      </div>
      {confirmingRemoval && (
        <InlineBanner variant="warning" title="Xác nhận bỏ thiết bị khỏi phòng"
          description={`Sẽ bỏ: ${removed.map((item) => item.equipmentName).join(', ')}. Thiết bị vẫn còn trong danh mục. Bấm nút lưu lần nữa để xác nhận.`} />
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={!changed || pending}
          onClick={() => { edit(toLines(stored)); setErrors({}) }}>Hoàn tác</Button>
        <Button type="submit" disabled={!changed} isLoading={pending} loadingText="Đang lưu…">
          {confirmingRemoval ? 'Xác nhận bỏ và lưu' : 'Lưu thiết bị'}
        </Button>
      </div>
    </form>
  )
}

export function RoomDetailDialog({ roomId, onClose, onChanged }: {
  roomId: number
  onClose: () => void
  onChanged: (message: string) => void
}) {
  const [saving, setSaving] = useState(false)
  const load = useCallback(async (signal: AbortSignal) => {
    const [room, catalog] = await Promise.all([getRoom(roomId, signal), listAll(listEquipment, signal)])
    return { room, catalog }
  }, [roomId])
  const { resource, retry } = useManagementQuery(load, { auxiliary: true })
  const data = resource.status === 'ready' ? resource.data : undefined
  const room = data?.room

  return (
    <ManagementDialog title={room?.name ?? 'Chi tiết phòng'} onClose={() => { if (!saving) onClose() }}>
      {resource.status === 'loading' && (
        <DetailPanelSkeleton sections={2} label="Đang tải chi tiết phòng…" />
      )}
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được chi tiết phòng" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {data && room && (
        <div className="flex flex-col gap-6">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {([
              ['Loại phòng', room.roomType],
              ['Trạng thái', room.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng sử dụng'],
              ['Sức chứa', `${room.capacity} người`],
              ['Diện tích', room.areaM2 == null ? '—' : `${room.areaM2.toLocaleString('vi-VN')} m²`],
              ['Vị trí', room.location || '—'],
              ['Môn phù hợp', room.sports.map((sport) => sport.name).join(', ') || '—'],
              ['Mô tả', room.description || '—'],
            ] as const).map(([term, value]) => (
              <div key={term} className="min-w-0">
                <dt className="text-xs text-text-muted">{term}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
          {room.imageUrls.length > 0 && (
            <ul aria-label="Ảnh phòng" className="flex gap-2 overflow-x-auto">
              {room.imageUrls.map((url, index) => (
                <li key={`${url}-${index}`} className="shrink-0">
                  <RoomImage src={url} alt={`Ảnh ${index + 1} của ${room.name}`}
                    className="h-24 w-36 rounded border border-border-divider" />
                </li>
              ))}
            </ul>
          )}
          <section aria-labelledby="scms-room-equipment" className="flex flex-col gap-3">
            <h3 id="scms-room-equipment" className="font-display text-lg font-bold">Thiết bị của phòng</h3>
            <EquipmentEditor key={signature(room.equipments)} room={room} catalog={data.catalog}
              onBusy={setSaving} onSaved={() => onChanged('Đã cập nhật thiết bị của phòng')} />
          </section>
          <section aria-labelledby="scms-room-closures" className="flex flex-col gap-2">
            <h3 id="scms-room-closures" className="font-display text-lg font-bold">Lịch khóa phòng</h3>
            {room.closures.length ? (
              <ul className="flex flex-col gap-2 text-sm text-text-secondary">
                {room.closures.map((closure) => (
                  <li key={closure.id} className="rounded border border-border-divider p-3">
                    <span className="font-semibold text-text-primary">{closureTypes[closure.closureType] ?? closure.closureType}</span>
                    {' · '}{vietnamTime.format(new Date(closure.startsAt))} – {vietnamTime.format(new Date(closure.endsAt))}
                    {closure.note && <span className="block text-xs text-text-muted">{closure.note}</span>}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-text-muted">Không có lịch khóa đang hiệu lực.</p>}
            <p className="text-xs text-text-muted">Quản lý lịch khóa tại mục Khóa phòng.</p>
          </section>
        </div>
      )}
    </ManagementDialog>
  )
}
