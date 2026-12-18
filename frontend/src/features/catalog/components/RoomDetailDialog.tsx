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
import { ImageGallery } from './ImageGallery'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementFilters } from '@/components/management/ManagementTable'
import { Plus, Trash2 } from 'lucide-react'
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
      {lines.length > 0 && <h3 className="text-sm font-semibold text-text-primary">Thiết bị đã lắp ({lines.length})</h3>}
      {!lines.length && <p className="text-sm text-text-muted">Phòng chưa có thiết bị.</p>}
      <ul className="flex flex-col gap-3">
        {lines.map((line) => (
          <li key={line.equipmentId} className="flex flex-wrap items-start gap-3 rounded-lg border border-border-divider bg-bg-surface p-3">
            <p className="min-w-0 grow basis-[160px] text-sm font-semibold">
              {line.name}<span className="block text-xs font-normal text-text-muted">Đơn vị: {line.unit}</span>
              {Number(line.brokenQty) > 0 && <span className="block text-xs font-medium text-status-danger">{Number(line.brokenQty)} cái đang hỏng</span>}
            </p>
            {(['totalQty', 'brokenQty'] as const).map((key) => (
              <div key={key} className="w-28">
                <CatalogField label={key === 'totalQty' ? 'Tổng' : 'Đang hỏng'} error={errors[line.equipmentId]?.[key]}>
                  {(field) => <input {...field} inputMode="numeric" value={line[key]} disabled={pending}
                    className={`${field.className} ${key === 'brokenQty' && Number(line[key]) > 0 ? 'border-status-danger font-semibold text-status-danger' : ''}`}
                    aria-label={`${key === 'totalQty' ? 'Số lượng tổng' : 'Số đang hỏng'} của ${line.name}`}
                    onChange={(event) => edit(lines.map((entry) => entry.equipmentId === line.equipmentId
                      ? { ...entry, [key]: event.target.value } : entry))} />}
                </CatalogField>
              </div>
            ))}
            <Button variant="ghost" className="mt-7" disabled={pending} aria-label={`Bỏ ${line.name} khỏi phòng`}
              onClick={() => edit(lines.filter((entry) => entry.equipmentId !== line.equipmentId))}>
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <h3 className="mt-2 text-sm font-semibold text-text-primary">Thêm thiết bị</h3>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Tìm thiết bị để thêm" className={`${managementControl} min-w-0 grow basis-[200px]`} placeholder="Tìm thiết bị để thêm" value={search} onChange={event => setSearch(event.target.value)} />
        <Select aria-label="Lọc nhóm thiết bị" className={managementControl} value={group} onChange={event => setGroup(event.target.value)}>
          <option value="">Tất cả nhóm</option>
          {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </Select>
        <div className="flex max-h-48 w-full flex-col gap-1 overflow-y-auto">
          {available.map(item => <button key={item.id} type="button" disabled={pending}
            className="flex items-center gap-2 rounded-lg border border-border-divider px-3 py-2 text-left text-sm transition-colors hover:border-brand-orange"
            onClick={() => add(String(item.id))}>
            <Plus className="size-4 shrink-0 text-brand-orange" aria-hidden="true" />
            <span className="min-w-0 grow break-words">{item.name}</span>
            <span className="shrink-0 text-xs text-text-muted">{EQUIPMENT_GROUPS[item.category]}</span>
          </button>)}
          {!available.length && <p className="text-sm text-text-muted">Không còn thiết bị phù hợp để thêm.</p>}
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

const TABS = [
  { value: 'equipment', label: 'Thiết bị' },
  { value: 'closures', label: 'Lịch khóa' },
] as const
type DetailTab = (typeof TABS)[number]['value']

export function RoomDetailDialog({ roomId, onClose, onChanged }: {
  roomId: number
  onClose: () => void
  onChanged: (message: string) => void
}) {
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState<DetailTab>('equipment')
  const load = useCallback(async (signal: AbortSignal) => {
    const [room, catalog] = await Promise.all([getRoom(roomId, signal), listAll(listEquipment, signal)])
    return { room, catalog }
  }, [roomId])
  const { resource, retry } = useManagementQuery(load, { auxiliary: true })
  const data = resource.status === 'ready' ? resource.data : undefined
  const room = data?.room
  const tabs = room
    ? [
        { value: 'equipment' as const, label: `Thiết bị (${room.equipments.length})` },
        { value: 'closures' as const, label: `Lịch khóa (${room.closures.length})` },
      ]
    : TABS

  return (
    <ManagementDialog size="wide" title={room?.name ?? 'Chi tiết phòng'} onClose={() => { if (!saving) onClose() }}>
      {resource.status === 'loading' && (
        <DetailPanelSkeleton sections={2} label="Đang tải chi tiết phòng…" />
      )}
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được chi tiết phòng" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {data && room && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <ImageGallery urls={room.imageUrls} title={room.name} />
            <div className="flex min-w-0 flex-col gap-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <StatusDot tone={room.status === 'ACTIVE' ? 'success' : 'muted'}
                  label={room.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng sử dụng'} />
                <span className="text-text-secondary">{room.roomType}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {([
                  ['Sức chứa', `${room.capacity} người`],
                  ['Diện tích', room.areaM2 == null ? '—' : `${room.areaM2.toLocaleString('vi-VN')} m²`],
                  ['Vị trí', room.location || '—'],
                ] as const).map(([term, value]) => (
                  <div key={term} className="min-w-0">
                    <dt className="text-xs text-text-muted">{term}</dt>
                    <dd className="break-words text-text-primary">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="text-sm">
                <p className="mb-1.5 text-xs text-text-muted">Môn phù hợp</p>
                {room.sports.length ? (
                  <ul className="flex flex-wrap gap-1.5">
                    {room.sports.map((sport) => (
                      <li key={sport.id} className="rounded-full border border-border-default bg-bg-surface px-2.5 py-0.5 text-xs text-text-secondary">{sport.name}</li>
                    ))}
                  </ul>
                ) : <p className="text-text-muted">—</p>}
              </div>
              {room.description && (
                <div className="text-sm">
                  <p className="mb-1 text-xs text-text-muted">Mô tả</p>
                  <p className="whitespace-pre-wrap break-words text-text-secondary">{room.description}</p>
                </div>
              )}
            </div>
          </div>

          <ManagementFilters<DetailTab> label="Thông tin phòng" options={tabs} value={tab} onChange={setTab} />

          {tab === 'equipment' && (
            <section aria-labelledby="scms-room-equipment" className="flex flex-col gap-3">
              <h3 id="scms-room-equipment" className="sr-only">Thiết bị của phòng</h3>
              <EquipmentEditor key={signature(room.equipments)} room={room} catalog={data.catalog}
                onBusy={setSaving} onSaved={() => onChanged('Đã cập nhật thiết bị của phòng')} />
            </section>
          )}
          {tab === 'closures' && (
            <section aria-labelledby="scms-room-closures" className="flex flex-col gap-2">
              <h3 id="scms-room-closures" className="sr-only">Lịch khóa phòng</h3>
              {room.closures.length ? (
                <ul className="flex flex-col gap-2 text-sm text-text-secondary">
                  {room.closures.map((closure) => (
                    <li key={closure.id} className="rounded-lg border border-border-divider bg-bg-surface p-3">
                      <span className="font-semibold text-text-primary">{closureTypes[closure.closureType] ?? closure.closureType}</span>
                      {' · '}{vietnamTime.format(new Date(closure.startsAt))} – {vietnamTime.format(new Date(closure.endsAt))}
                      {closure.note && <span className="block text-xs text-text-muted">{closure.note}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-text-muted">Không có lịch khóa đang hiệu lực.</p>}
              <p className="text-xs text-text-muted">Quản lý lịch khóa tại mục Khóa phòng.</p>
            </section>
          )}
        </div>
      )}
    </ManagementDialog>
  )
}
