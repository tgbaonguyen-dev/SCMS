import { Select } from '@/components/ui/Select'
import { EQUIPMENT_GROUPS } from '@/utils/enumLabels'
import { useCallback, useState, type FormEvent } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { createEquipment, deleteEquipment, getEquipment, listAll, listEquipment, listRooms, updateEquipment } from '@/features/catalog/api/catalogApi'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import { CatalogField, CatalogFilterBar, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { CatalogRecordDialog } from '@/features/catalog/components/CatalogRecordDialog'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { isOutdated, sameEquipmentContent } from '@/features/catalog/schemas/catalogRecords'
import { validateEquipment, type FieldErrors } from '@/features/catalog/schemas/catalogValidation'
import type { EquipmentDto, EquipmentInput } from '@/features/catalog/types/catalog.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'

const columns = ['Tên thiết bị', 'Nhóm', 'Đơn vị', 'Đã lắp', 'Hoạt động tốt', 'Hư hỏng', 'Tên phòng', 'Thao tác']

const equipmentUnits = ['cái', 'chiếc', 'bộ', 'đôi', 'quả', 'tấm', 'sợi', 'cuộn', 'ống', 'hộp', 'thanh', 'đĩa', 'máy'] as const
const equipmentPresets = {
  FITNESS_MACHINE: { 'Máy chạy bộ': 'máy', 'Xe đạp tập': 'chiếc', 'Máy chèo thuyền': 'máy', 'Máy tập đa năng': 'máy' },
  WEIGHT: { 'Tạ đơn': 'quả', 'Tạ ấm': 'quả', 'Bánh tạ': 'đĩa', 'Thanh đòn': 'thanh' },
  SPORT_EQUIPMENT: {
    'Bóng chuyền tiêu chuẩn': 'quả', 'Bóng rổ da chuẩn số 7': 'quả', 'Bàn bóng bàn': 'chiếc', 'Vợt bóng bàn': 'chiếc',
    'Vợt & ống cầu lông': 'bộ', 'Lưới cầu lông': 'tấm', 'Vợt tennis': 'chiếc', 'Bóng tennis': 'quả',
  },
  TRAINING_ACCESSORY: {
    'Thảm tập Yoga TPE 6mm': 'tấm', 'Thảm tập': 'tấm', 'Dây nhảy': 'sợi',
    'Dây kháng lực': 'sợi', 'Bóng tập': 'quả', 'Gạch yoga': 'cái',
  },
  AQUATIC_EQUIPMENT: { 'Phao lưng & ván tập bơi': 'bộ', 'Phao tập bơi': 'cái', 'Ván tập bơi': 'cái', 'Phao cứu sinh': 'cái' },
  ELECTRONIC: { 'Loa': 'chiếc', 'Micro': 'chiếc', 'Bảng điểm điện tử': 'cái', 'Đồng hồ bấm giờ': 'chiếc' },
  FACILITY: { 'Tủ đồ': 'chiếc', 'Ghế dài': 'chiếc', 'Quạt': 'chiếc', 'Máy điều hòa': 'máy', 'Máy lọc nước': 'máy' },
} satisfies Record<string, Record<string, typeof equipmentUnits[number]>>
const presetsByName = new Map(Object.entries(equipmentPresets).flatMap(([category, items]) =>
  Object.entries(items).map(([name, unit]) => [name, { name, category, unit }] as const),
))

function EquipmentChoice({ field, value, custom, error, onChange }: {
  field: 'name' | 'unit'
  value: string
  custom: boolean
  error?: string
  onChange: (value: string, custom: boolean) => void
}) {
  const isName = field === 'name'
  const label = isName ? 'Tên thiết bị' : 'Đơn vị tính'
  const [customValue, setCustomValue] = useState(custom ? value : '')
  const option = (text: string) => <option key={text} value={text}>{text}</option>

  return (
    <>
      <CatalogField label={label} required error={custom ? undefined : error}>
        {props => (
          <Select {...props} required value={custom ? 'OTHER' : value} onValueChange={choice => {
            if (custom) setCustomValue(value)
            onChange(choice === 'OTHER' ? customValue : choice, choice === 'OTHER')
          }}>
            <option value="" disabled>Chọn {label.toLowerCase()}</option>
            {isName ? Object.entries(equipmentPresets).map(([group, items]) => (
              <optgroup key={group} label={EQUIPMENT_GROUPS[group]}>{Object.keys(items).map(option)}</optgroup>
            )) : equipmentUnits.map(option)}
            <option value="OTHER">Khác</option>
          </Select>
        )}
      </CatalogField>
      {custom && (
        <TextField label={label + ' khác'} required value={value} maxLength={isName ? 150 : 50}
          error={error} onChange={event => onChange(event.target.value, true)} />
      )}
    </>
  )
}

interface EquipmentFormProps {
  onClose: () => void
  onSaved: (message: string) => void
  /** The list behind the dialog no longer matches the server. */
  onOutdated: () => void
}

/** Create when `equipmentId` is absent; otherwise edit, starting from the latest detail. */
function EquipmentFormDialog({ equipmentId, ...props }: EquipmentFormProps & { equipmentId?: number }) {
  return equipmentId === undefined
    ? <EquipmentForm {...props} />
    : <EquipmentEditDialog equipmentId={equipmentId} {...props} />
}

function EquipmentEditDialog({ equipmentId, ...props }: EquipmentFormProps & { equipmentId: number }) {
  const load = useCallback((signal: AbortSignal) => getEquipment(equipmentId, signal), [equipmentId])
  return (
    <CatalogRecordDialog title="Sửa thiết bị" load={load} onClose={props.onClose} onOutdated={props.onOutdated}>
      {(equipment) => <EquipmentForm equipment={equipment} {...props} />}
    </CatalogRecordDialog>
  )
}

function EquipmentForm({ equipment, onClose, onSaved, onOutdated }: EquipmentFormProps & {
  equipment?: EquipmentDto
}) {
  const [stale, setStale] = useState(false)
  const [draft, setDraft] = useState<EquipmentInput>({
    name: equipment?.name ?? '',
    category: equipment?.category ?? '',
    unit: equipment?.unit ?? '',
  })
  const [errors, setErrors] = useState<FieldErrors<keyof EquipmentInput>>({})
  const [customName, setCustomName] = useState(!!draft.name && !presetsByName.has(draft.name))
  const [customUnit, setCustomUnit] = useState(!!draft.unit && !equipmentUnits.some(unit => unit === draft.unit))
  const { pending, error, run } = useCatalogMutation()
  const set = (patch: Partial<EquipmentInput>) => setDraft((previous) => ({ ...previous, ...patch }))
  const close = () => { if (!pending) onClose() }

  function changeName(name: string, custom: boolean) {
    setCustomName(custom)
    const preset = custom ? undefined : presetsByName.get(name)
    if (preset) {
      setCustomUnit(false)
      setDraft(preset)
      setErrors({})
    } else {
      set({ name })
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validateEquipment(draft)
    setErrors(result.errors ?? {})
    if (!result.value) return
    const input = result.value
    void run(async () => {
      if (!equipment) {
        await createEquipment(input)
        onSaved('Đã thêm thiết bị vào danh mục')
        return
      }
      try {
        const latest = await getEquipment(equipment.id)
        if (!sameEquipmentContent(latest, equipment)) {
          setStale(true)
          onOutdated()
          return
        }
        await updateEquipment(equipment.id, input)
        onSaved('Đã cập nhật thiết bị')
      } catch (failure) {
        if (isOutdated(failure)) onOutdated()
        throw failure
      }
    })
  }

  return (
    <ManagementDialog title={equipment ? 'Sửa thiết bị' : 'Thêm thiết bị'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && <CatalogStaleRecord />}
        <EquipmentChoice field="name" value={draft.name} custom={customName} error={errors.name} onChange={changeName} />
        <label className="grid gap-2 text-sm">Nhóm thiết bị *
          <Select data-testid="equipment-category" aria-label="Nhóm thiết bị" value={draft.category} onChange={event => set({ category: event.target.value })}>
            <option value="">Chọn nhóm thiết bị</option>
            {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
          {errors.category && <span role="alert" className="text-status-danger">{errors.category}</span>}
        </label>
        <EquipmentChoice field="unit" value={draft.unit} custom={customUnit} error={errors.unit}
          onChange={(unit, custom) => { setCustomUnit(custom); set({ unit }) }} />
        <CatalogFormActions pending={pending} blocked={stale} submitLabel="Lưu" onCancel={close} />
      </form>
    </ManagementDialog>
  )
}

export function EquipmentCatalogPage() {
  const { showToast } = useToast()
  const list = useCatalogList(listEquipment, { category: '' })
  const form = useFormInstance<{ equipmentId?: number }>()
  const [confirmDelete, setConfirmDelete] = useState<EquipmentDto>()
  const write = useCatalogMutation()
  // Allocation comes from room records; a failure here leaves the catalog itself usable.
  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const rooms = useManagementQuery(loadRooms, { auxiliary: true })

  function allocation(equipmentId: number) {
    if (rooms.resource.status !== 'ready') return
    return rooms.resource.data.flatMap((room) => room.equipments
      .filter((line) => line.equipmentId === equipmentId)
      .map((line) => ({ roomId: room.id, room: room.name, total: line.totalQty, good: line.totalQty - line.brokenQty })))
  }

  function saved(title: string) {
    write.clearError()
    showToast({ variant: 'success', title })
    list.reload()
  }

  const remove = (equipment: EquipmentDto) => void write.run(async () => {
    try {
      await deleteEquipment(equipment.id)
      saved('Đã xóa thiết bị')
    } catch (failure) {
      list.reload()
      throw failure
    }
  })

  return (
    <>
      <ManagementHeading title="Thiết Bị"
        action={<Button onClick={() => form.open({})}>Thêm thiết bị</Button>} />
      <div className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-3.5 backdrop-blur-md">
        <Select aria-label="Lọc nhóm thiết bị" value={list.query.category}
          onChange={event => list.setFilter({ category: event.target.value })}>
          <option value="">Tất cả nhóm thiết bị</option>
          {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </Select>
        <CatalogFilterBar label="Tìm thiết bị" placeholder="Tìm theo tên…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} />
      </div>
      {rooms.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được số lượng theo phòng"
          description={rooms.resource.message} actionLabel="Thử lại" onAction={rooms.retry} />
      )}
      <CatalogWriteError message={write.error} />
      <ManagementTable label="Danh mục thiết bị" headers={columns} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} totalCount={list.data?.totalCount} onPage={list.setPage} />}>
        {list.data?.items.length ? list.data.items.map((equipment) => {
          const lines = allocation(equipment.id)
          const total = lines?.reduce((sum, item) => sum + item.total, 0)
          const good = lines?.reduce((sum, item) => sum + item.good, 0)
          return (
            <tr key={equipment.id} className={managementRow}>
              <td className={`${managementCell} whitespace-nowrap font-semibold text-text-primary`}>{equipment.name}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{EQUIPMENT_GROUPS[equipment.category]}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{equipment.unit}</td>
              <td className={managementCell}>{total ?? '—'}</td>
              <td className={managementCell}>{good ?? '—'}</td>
              <td className={managementCell}>{total == null || good == null ? '—' : total - good}</td>
              <td className={managementCell}>
                {lines?.length ? lines.map(line => (
                  <div key={line.roomId} className="min-w-44 max-w-72 wrap-anywhere">{line.room}</div>
                )) : lines ? 'Chưa lắp' : '—'}
              </td>
              <td className={`${managementCell} whitespace-nowrap text-right`}>
                <TableActionGroup>
                  <TableIconAction
                    label={`Sửa thiết bị ${equipment.name}`}
                    aria-label={`Sửa thiết bị ${equipment.name}`}
                    icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => form.open({ equipmentId: equipment.id })}
                  />
                  <TableIconAction
                    label={`Xóa thiết bị ${equipment.name}`}
                    aria-label={`Xóa thiết bị ${equipment.name}`}
                    tone="danger"
                    disabled={write.pending}
                    icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setConfirmDelete(equipment)}
                  />
                </TableActionGroup>
              </td>
            </tr>
          )
        }) : (
          <ManagementTableState columns={columns.length} resource={list.resource}
            unavailable="Danh mục thiết bị chưa khả dụng." onRetry={list.reload}
            empty={list.isFiltered ? 'Không có thiết bị phù hợp với bộ lọc.' : 'Chưa có thiết bị nào.'}
            onClear={list.isFiltered ? list.clear : undefined} />
        )}
      </ManagementTable>
      {form.current && (() => {
        const { key, value } = form.current
        return (
          <EquipmentFormDialog key={key} equipmentId={value.equipmentId} onClose={() => form.close(key)}
            onOutdated={list.reload} onSaved={(title) => { form.close(key); saved(title) }} />
        )
      })()}
      {confirmDelete && (
        <CatalogConfirm
          title={`Xóa thiết bị ${confirmDelete.name}?`}
          description="Thiết bị sẽ bị xóa khỏi danh mục. Hệ thống không cho phép xóa nếu thiết bị đang gắn trong phòng tập hoặc đã có phiếu báo hỏng."
          confirmLabel="Xóa thiết bị"
          onCancel={() => setConfirmDelete(undefined)}
          onConfirm={() => {
            const target = confirmDelete
            setConfirmDelete(undefined)
            remove(target)
          }}
        />
      )}
    </>
  )
}
