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
import { CatalogFilterBar, CatalogFormActions, CatalogStaleRecord, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { CatalogRecordDialog } from '@/features/catalog/components/CatalogRecordDialog'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { isOutdated, sameEquipmentContent } from '@/features/catalog/schemas/catalogRecords'
import { validateEquipment, type FieldErrors } from '@/features/catalog/schemas/catalogValidation'
import type { EquipmentDto, EquipmentInput } from '@/features/catalog/types/catalog.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'

const columns = ['Tên thiết bị', 'Nhóm', 'Đơn vị', 'Đã lắp', 'Hoạt động tốt', 'Hư hỏng', 'Số phòng', 'Thao tác']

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
      {(equipment, reload) => <EquipmentForm equipment={equipment} onReload={reload} {...props} />}
    </CatalogRecordDialog>
  )
}

function EquipmentForm({ equipment, onReload, onClose, onSaved, onOutdated }: EquipmentFormProps & {
  equipment?: EquipmentDto
  onReload?: () => void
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
    <ManagementDialog title={equipment ? 'Sửa thiết bị' : 'Thêm thiết bị'} onClose={close}>
      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <CatalogWriteError message={error} />
        {stale && onReload && <CatalogStaleRecord onReload={onReload} />}
        <TextField label="Tên thiết bị" required value={draft.name} maxLength={150} error={errors.name}
          onChange={(event) => set({ name: event.target.value })} />
        <label className="grid gap-2 text-sm">Nhóm thiết bị *
          <Select data-testid="equipment-category" aria-label="Nhóm thiết bị" value={draft.category} onChange={event => set({ category: event.target.value })}>
            <option value="">Chọn nhóm thiết bị</option>
            {Object.entries(EQUIPMENT_GROUPS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
          </Select>
          {errors.category && <span role="alert" className="text-status-danger">{errors.category}</span>}
        </label>
        <TextField label="Đơn vị tính" required value={draft.unit} maxLength={50} error={errors.unit}
          onChange={(event) => set({ unit: event.target.value })} />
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
      .map((line) => ({ room: room.name, total: line.totalQty, good: line.totalQty - line.brokenQty })))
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
                {lines?.length ? <details>
                  <summary className="cursor-pointer whitespace-nowrap text-brand-orange">{lines.length} phòng</summary>
                  <ul className="mt-2 grid min-w-52 gap-2">
                    {lines.map(line => <li key={line.room}><strong>{line.room}</strong><br />
                      {line.total} đã lắp · {line.good} tốt · {line.total - line.good} hỏng</li>)}
                  </ul>
                </details> : lines ? 'Chưa lắp' : '—'}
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
