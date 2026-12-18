import { CatalogButton, CatalogSelect } from '@/features/catalog/components/CatalogOptions'
import { StatusFilter } from '@/components/management/StatusFilter'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { Select } from '@/components/ui/Select'
import { EQUIPMENT_GROUPS } from '@/utils/enumLabels'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { Eye, Pencil, Trash2 } from 'lucide-react'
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
import { CatalogFilterBar, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { CatalogRecordDialog } from '@/features/catalog/components/CatalogRecordDialog'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { isOutdated, sameEquipmentContent } from '@/features/catalog/schemas/catalogRecords'
import { validateEquipment, type FieldErrors } from '@/features/catalog/schemas/catalogValidation'
import type { EquipmentDto, EquipmentInput, RoomListItemDto } from '@/features/catalog/types/catalog.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'

const columns = ['Thiết bị', 'Nhóm', 'Đơn vị', { label: 'Đã lắp', align: 'right', className: 'w-28' }, { label: 'Hư hỏng', align: 'right', className: 'w-28' }, { label: 'Thao tác', align: 'right', className: 'w-28' }] as const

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
  const { pending, error, run } = useCatalogMutation()
  const set = (patch: Partial<EquipmentInput>) => setDraft((previous) => ({ ...previous, ...patch }))
  const close = () => { if (!pending) onClose() }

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
    <ManagementDialog size="standard" title={equipment ? 'Sửa thiết bị' : 'Thêm thiết bị'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && <CatalogStaleRecord />}
        <TextField
          label="Tên thiết bị"
          required
          value={draft.name}
          maxLength={150}
          placeholder="VD: Máy chạy bộ, Tạ đơn 5kg, Vợt cầu lông..."
          error={errors.name}
          onChange={event => set({ name: event.target.value })}
        />
        <label className="grid gap-2 text-sm">Nhóm thiết bị <span className="text-brand-orange">*</span>
          <Select data-testid="equipment-category" aria-label="Nhóm thiết bị" value={draft.category} onChange={event => set({ category: event.target.value })}>
            <option value="">Chọn nhóm thiết bị</option>
            {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
          {errors.category && <span role="alert" className="text-status-danger">{errors.category}</span>}
        </label>
        <CatalogSelect catalog="equipment-units" value={draft.unit} error={errors.unit} onChange={unit => set({ unit })} />
        <CatalogFormActions pending={pending} blocked={stale} submitLabel="Lưu" onCancel={close} />
      </form>
    </ManagementDialog>
  )
}


/** Installed and broken counts per equipment, summed over the room records. */
function equipmentTotals(rooms: RoomListItemDto[] | undefined) {
  const totals = new Map<number, { total: number, broken: number }>()
  for (const room of rooms ?? []) {
    for (const line of room.equipments) {
      const current = totals.get(line.equipmentId) ?? { total: 0, broken: 0 }
      totals.set(line.equipmentId, { total: current.total + line.totalQty, broken: current.broken + line.brokenQty })
    }
  }
  return totals
}

function buildEquipmentLocal(rooms: RoomListItemDto[] | undefined) {
  const totals = equipmentTotals(rooms)
  const total = (item: EquipmentDto) => rooms ? totals.get(item.id)?.total ?? 0 : null
  const broken = (item: EquipmentDto) => rooms ? totals.get(item.id)?.broken ?? 0 : null
  return {
    clientKeys: ['condition'],
    matches: (item: EquipmentDto, filters: Record<string, string>) =>
      !filters.condition || (filters.condition === 'BROKEN') === ((broken(item) ?? 0) > 0),
    searchText: (item: EquipmentDto) => `${item.name} ${item.unit}`,
    sorts: [
    numberSort<EquipmentDto>('installed-desc', 'Đã lắp nhiều nhất', total, 'desc'),
    numberSort<EquipmentDto>('installed-asc', 'Đã lắp ít nhất', total),
    numberSort<EquipmentDto>('broken-desc', 'Hư hỏng nhiều nhất', broken, 'desc'),
    numberSort<EquipmentDto>('broken-asc', 'Hư hỏng ít nhất', broken),
    textSort<EquipmentDto>('unit-asc', 'Đơn vị A → Z', (item) => item.unit),
    textSort<EquipmentDto>('unit-desc', 'Đơn vị Z → A', (item) => item.unit, 'desc'),
    textSort<EquipmentDto>('name-asc', 'Tên A → Z', (item) => item.name),
    textSort<EquipmentDto>('name-desc', 'Tên Z → A', (item) => item.name, 'desc'),
    textSort<EquipmentDto>('group-asc', 'Nhóm A → Z', (item) => item.category),
    textSort<EquipmentDto>('group-desc', 'Nhóm Z → A', (item) => item.category, 'desc'),
    dateSort<EquipmentDto>('newest', 'Mới tạo gần đây', (item) => item.createdAt),
    ],
    columnSorts: {
      'Thiết bị': { asc: 'name-asc', desc: 'name-desc' },
      Nhóm: { asc: 'group-asc', desc: 'group-desc' },
      'Đơn vị': { asc: 'unit-asc', desc: 'unit-desc' },
      'Đã lắp': { asc: 'installed-asc', desc: 'installed-desc', first: 'desc' as const },
      'Hư hỏng': { asc: 'broken-asc', desc: 'broken-desc', first: 'desc' as const },
    },
  }
}

export function EquipmentCatalogPage() {
  const { showToast } = useToast()
  // Allocation comes from room records; a failure here leaves the catalog itself usable.
  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const rooms = useManagementQuery(loadRooms, { auxiliary: true })
  const roomRows = rooms.resource.status === 'ready' ? rooms.resource.data : undefined
  const equipmentLocal = useMemo(() => buildEquipmentLocal(roomRows), [roomRows])
  const list = useCatalogList(listEquipment, { category: '', condition: '' }, equipmentLocal)
  const form = useFormInstance<{ equipmentId?: number }>()
  const [confirmDelete, setConfirmDelete] = useState<EquipmentDto>()
  const [viewing, setViewing] = useState<EquipmentDto>()
  const write = useCatalogMutation()
  function allocation(equipmentId: number) {
    if (rooms.resource.status !== 'ready') return
    return rooms.resource.data.flatMap((room) => room.equipments
      .filter((line) => line.equipmentId === equipmentId)
      .map((line) => ({ roomId: room.id, room: room.name, total: line.totalQty, broken: line.brokenQty })))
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
        action={<div className="flex flex-wrap gap-2">
          <CatalogButton catalog="equipment-units" onChanged={list.reload} />
          <Button onClick={() => form.open({})}>Thêm thiết bị</Button>
        </div>} />
      <CatalogFilterBar label="Tìm thiết bị" placeholder="Tìm theo tên…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort} instant>
          <ToolbarField label="Nhóm thiết bị">
<Select aria-label="Lọc nhóm thiết bị" value={list.query.category}
            onChange={(event) => list.setFilter({ category: event.target.value })}>
            <option value="">Tất cả nhóm thiết bị</option>
            {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
</ToolbarField>
          <StatusFilter label="Tình trạng thiết bị" title="Tình trạng" value={list.query.condition} onChange={(condition) => list.setFilter({ condition })}
            options={[{ value: 'BROKEN', label: 'Có hư hỏng' }, { value: 'OK', label: 'Không hư hỏng' }]} />
        </CatalogFilterBar>
      {rooms.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được số lượng theo phòng"
          description={rooms.resource.message} actionLabel="Thử lại" onAction={rooms.retry} />
      )}
      <CatalogWriteError message={write.error} />
      <ManagementTable label="Danh mục thiết bị" stickyActions headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />}>
        {list.data?.items.length ? list.data.items.map((equipment) => {
          const lines = allocation(equipment.id)
          const total = lines?.reduce((sum, item) => sum + item.total, 0)
          const broken = lines?.reduce((sum, item) => sum + item.broken, 0)
          return (
            <tr key={equipment.id} className={managementRow}>
              <td className={`${managementCell} font-semibold text-text-primary`}>{equipment.name}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{EQUIPMENT_GROUPS[equipment.category]}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{equipment.unit}</td>
              <td className={`${managementCell} text-right font-semibold tabular-nums text-text-primary`}>{total ?? '—'}</td>
              <td className={`${managementCell} text-right font-semibold tabular-nums ${broken ? 'text-status-danger' : 'text-text-muted'}`}>{broken ?? '—'}</td>
              <td className={`${managementCell} whitespace-nowrap text-right`}>
                <TableActionGroup>
                  <TableIconAction
                    label={`Chi tiết thiết bị ${equipment.name}`}
                    aria-label={`Chi tiết thiết bị ${equipment.name}`}
                    icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setViewing(equipment)}
                  />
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
      {viewing && (
        <ManagementDialog title={viewing.name} description={`${EQUIPMENT_GROUPS[viewing.category]} · Đơn vị: ${viewing.unit}`}
          onClose={() => setViewing(undefined)}
          footer={<Button type="button" variant="secondary" onClick={() => setViewing(undefined)}>Đóng</Button>}>
          {(() => {
            const lines = allocation(viewing.id)
            if (!lines) return <p className="text-sm text-text-muted">Chưa tải được danh sách phòng.</p>
            if (!lines.length) return <p className="text-sm text-text-muted">Thiết bị chưa được lắp ở phòng nào.</p>
            return (
              <ul className="divide-y divide-border-divider text-sm">
                {lines.map((line) => (
                  <li key={line.roomId} className="flex items-center justify-between gap-3 py-2">
                    <span className="text-text-primary">{line.room}</span>
                    <span className="tabular-nums text-text-secondary">
                      {line.total - line.broken}/{line.total} hoạt động
                      {line.broken > 0 && <span className="ml-2 font-semibold text-status-danger">{line.broken} hỏng</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )
          })()}
        </ManagementDialog>
      )}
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
