import { CatalogButton } from '@/features/catalog/components/CatalogOptions'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { StatusFilter } from '@/components/management/StatusFilter'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { useCallback, useState } from 'react'
import { Eye, PauseCircle, Pencil, PlayCircle } from 'lucide-react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import {
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { ViewToggle, type ListView } from '@/components/management/ViewToggle'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
import { getRoom, listAll, listRooms, listSports, updateRoom } from '@/features/catalog/api/catalogApi'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import { CatalogFilterBar, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { RoomDetailDialog } from '@/features/catalog/components/RoomDetailDialog'
import { RoomFormDialog } from '@/features/catalog/components/RoomFormDialog'
import { ZoomableImage } from '@/features/catalog/components/ZoomableImage'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { toRoomInput } from '@/features/catalog/schemas/catalogRecords'
import type { RoomListItemDto } from '@/features/catalog/types/catalog.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'
import { Select } from '@/components/ui/Select'
import { RoomImage } from '@/features/catalog/components/RoomImage'

function RoomCard({ room, index, busy, onDetail, onEdit, onStatus }: {
  room: RoomListItemDto
  index: number
  busy: boolean
  onDetail: () => void
  onEdit: () => void
  onStatus: () => void
}) {
  const active = room.status === 'ACTIVE'

  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.24) }}
      className="h-full min-w-0"
    >
      <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border-default bg-bg-card backdrop-blur-md transition-colors hover:border-white/[0.16]">
        <button type="button" aria-label={`Xem ảnh của ${room.name}`} onClick={onDetail}
          className="group relative block w-full cursor-pointer overflow-hidden">
          <RoomImage src={room.imageUrls[0]} alt="" className="aspect-[16/10] w-full transition-transform duration-300 group-hover:scale-[1.03]" />
          {room.imageUrls.length > 1 && (
            <span className="absolute bottom-2 right-2 rounded-md bg-black/65 px-2 py-0.5 text-xs tabular-nums text-white">
              {room.imageUrls.length} ảnh
            </span>
          )}
        </button>
        <div className="flex min-w-0 grow flex-col gap-2 p-4">
          <h2 className="line-clamp-2 break-words text-section-heading font-semibold text-text-primary" title={room.name}>
            {room.name}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <StatusDot
              tone={active ? 'success' : 'muted'}
              textClassName="whitespace-nowrap text-text-secondary"
              label={active ? 'Hoạt động' : 'Ngừng sử dụng'}
            />
            <span className="text-text-muted">{room.roomType}</span>
          </div>
          <div className="mt-auto flex items-center justify-end border-t border-white/[0.07] pt-3">
            <TableActionGroup>
              <TableIconAction
                label={`Chi tiết phòng ${room.name}`}
                aria-label={`Chi tiết phòng ${room.name}`}
                icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                onClick={onDetail}
              />
              <TableIconAction
                label={`Sửa phòng ${room.name}`}
                aria-label={`Sửa phòng ${room.name}`}
                icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                onClick={onEdit}
              />
              <TableIconAction
                label={`${active ? 'Ngừng sử dụng' : 'Sử dụng lại'} phòng ${room.name}`}
                aria-label={`${active ? 'Ngừng sử dụng' : 'Sử dụng lại'} phòng ${room.name}`}
                tone={active ? 'default' : 'accent'}
                disabled={busy}
                icon={
                  active ? (
                    <PauseCircle className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  )
                }
                onClick={onStatus}
              />
            </TableActionGroup>
          </div>
        </div>
      </article>
    </motion.li>
  )
}


const brokenTotal = (room: RoomListItemDto) => room.equipments.reduce((sum, line) => sum + line.brokenQty, 0)

const ROOM_LOCAL = {
  clientKeys: ['condition'],
  matches: (room: RoomListItemDto, filters: Record<string, string>) =>
    !filters.condition || (filters.condition === 'BROKEN') === (brokenTotal(room) > 0),
  searchText: (room: RoomListItemDto) => `${room.name} ${room.roomType} ${room.location ?? ''}`,
  sorts: [
    textSort<RoomListItemDto>('name-asc', 'Tên A → Z', (room) => room.name),
    textSort<RoomListItemDto>('name-desc', 'Tên Z → A', (room) => room.name, 'desc'),
    numberSort<RoomListItemDto>('capacity-desc', 'Sức chứa lớn → nhỏ', (room) => room.capacity, 'desc'),
    numberSort<RoomListItemDto>('capacity-asc', 'Sức chứa nhỏ → lớn', (room) => room.capacity),
    textSort<RoomListItemDto>('type-asc', 'Loại phòng A → Z', (room) => room.roomType),
    numberSort<RoomListItemDto>('area-desc', 'Diện tích lớn → nhỏ', (room) => room.areaM2 ?? null, 'desc'),
    numberSort<RoomListItemDto>('equipment-desc', 'Nhiều thiết bị nhất', (room) => room.equipments.reduce((sum, line) => sum + line.totalQty, 0), 'desc'),
    numberSort<RoomListItemDto>('equipment-asc', 'Ít thiết bị nhất', (room) => room.equipments.reduce((sum, line) => sum + line.totalQty, 0)),
    numberSort<RoomListItemDto>('broken-desc', 'Nhiều thiết bị hỏng nhất', brokenTotal, 'desc'),
    numberSort<RoomListItemDto>('broken-asc', 'Ít thiết bị hỏng nhất', brokenTotal),
    dateSort<RoomListItemDto>('newest', 'Mới tạo gần đây', (room) => room.createdAt),
  ],
  columnSorts: {
    Phòng: { asc: 'name-asc', desc: 'name-desc' },
    'Sức chứa': { asc: 'capacity-asc', desc: 'capacity-desc', first: 'desc' as const },
    'Thiết bị': { asc: 'equipment-asc', desc: 'equipment-desc', first: 'desc' as const },
    'Đang hỏng': { asc: 'broken-asc', desc: 'broken-desc', first: 'desc' as const },
  },
}

export function RoomsManagePage() {
  const { showToast } = useToast()
  const list = useCatalogList(listRooms, {
    status: '',
    condition: '',
    sportId: undefined as number | undefined,
    minCapacity: undefined as number | undefined,
  }, ROOM_LOCAL)
  const loadSports = useCallback((signal: AbortSignal) => listAll(listSports, signal), [])
  const sports = useManagementQuery(loadSports, { auxiliary: true })
  const form = useFormInstance<{ roomId?: number }>()
  const detail = useFormInstance<{ roomId: number }>()
  const [deactivating, setDeactivating] = useState<RoomListItemDto>()
  const write = useCatalogMutation()
  const [view, setView] = useState<ListView>('table')

  function saved(title: string) {
    write.clearError()
    showToast({ variant: 'success', title })
    list.reload()
  }

  // The card only identifies the room: the body comes from its latest detail, with status replaced.
  // Equipment is not part of this PUT.
  const setStatus = (room: RoomListItemDto, status: RoomListItemDto['status']) => void write.run(async () => {
    try {
      const latest = await getRoom(room.id)
      if (latest.status === status) {
        saved('Phòng đã ở trạng thái này, không cần thay đổi')
        return
      }
      await updateRoom(latest.id, { ...toRoomInput(latest), status })
      saved(status === 'ACTIVE' ? 'Phòng đã được sử dụng lại' : 'Đã ngừng sử dụng phòng')
    } catch (failure) {
      // The card may be outdated (or the outcome unknown), so read the list again.
      list.reload()
      throw failure
    }
  })

  return (
    <>
      <ManagementHeading title="Phòng Tập"
        action={<div className="flex flex-wrap gap-2">
          <ViewToggle value={view} onChange={setView} />
          <CatalogButton catalog="room-types" onChanged={list.reload} />
          <Button data-testid="create-room" onClick={() => form.open({})}>Thêm phòng mới</Button>
        </div>} />
      <CatalogFilterBar label="Tìm phòng" placeholder="Tìm theo tên, loại hoặc vị trí…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort && { ...list.toolbarSort, inHeaders: view === 'table' }} instant>
          <ToolbarField label="Môn">
<Select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
            onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
            <option value="">Tất cả môn</option>
            {sports.resource.status === 'ready' && sports.resource.data.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
          </Select>
</ToolbarField>
<StatusFilter label="Thiết bị hỏng" title="Thiết bị" value={list.query.condition} onChange={(condition) => list.setFilter({ condition })}
            options={[{ value: 'BROKEN', label: 'Có thiết bị hỏng' }, { value: 'OK', label: 'Không hỏng' }]} />
<StatusFilter label="Trạng thái phòng" value={list.query.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: 'ACTIVE', label: 'Hoạt động' }, { value: 'INACTIVE', label: 'Ngừng sử dụng' }]} />
          <ToolbarField label="Sức chứa">
<Select aria-label="Sức chứa tối thiểu" className={managementControl} value={list.query.minCapacity ?? ''}
            onValueChange={(value) => list.setFilter({ minCapacity: value ? Number(value) : undefined })}>
            <option value="">Mọi sức chứa</option>
            {[10, 20, 30, 50].map((capacity) => <option key={capacity} value={capacity}>Từ {capacity} người</option>)}
          </Select>
</ToolbarField>
        </CatalogFilterBar>
      {sports.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc môn" description={sports.resource.message}
          actionLabel="Thử lại" onAction={sports.retry} />
      )}
      <CatalogWriteError message={write.error} />
      {list.resource.status === 'loading' && view === 'grid' && (
        <CardGridSkeleton count={3} columns={3} label="Đang tải danh sách phòng…" />
      )}
      {list.resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được danh sách phòng" description={list.resource.message}
          actionLabel="Thử lại" onAction={list.reload} />
      )}
      {list.data && !list.data.items.length && (
        <p role="status" className="rounded-xl border border-border-default bg-bg-card px-4 py-10 text-center text-sm text-text-secondary backdrop-blur-md">
          {list.isFiltered ? 'Không có phòng phù hợp với bộ lọc.' : 'Chưa có phòng nào.'}
        </p>
      )}
      {list.data && list.data.items.length > 0 && view === 'table' && (
        <ManagementTable label="Danh sách phòng dạng bảng" columnSorts={list.columnSorts} sort={list.tableSort} headers={['Phòng', 'Sức chứa', 'Thiết bị', 'Đang hỏng', 'Trạng thái', { label: 'Thao tác', align: 'right' }]}>
          {list.data.items.map((room) => {
            const total = room.equipments.reduce((sum, item) => sum + item.totalQty, 0)
            const broken = room.equipments.reduce((sum, item) => sum + item.brokenQty, 0)
            const active = room.status === 'ACTIVE'
            return (
              <tr key={room.id} className={managementRow}>
                <td className={managementCell}>
                  <div className="flex items-center gap-3">
                    <ZoomableImage src={room.imageUrls[0]} title={room.name} className="h-12 w-[4.5rem] rounded-md" />
                    <button type="button" className="min-w-0 text-left font-semibold text-text-primary hover:text-brand-orange hover:underline"
                      onClick={() => detail.open({ roomId: room.id })}>
                      {room.name}
                    </button>
                  </div>
                </td>
                <td className={`${managementCell} tabular-nums`}>{room.capacity} người</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{total} thiết bị</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums ${broken > 0 ? 'font-semibold text-status-danger' : 'text-text-muted'}`}>{broken}</td>
                <td className={managementCell}>
                  <StatusDot tone={active ? 'success' : 'muted'} label={active ? 'Hoạt động' : 'Ngừng sử dụng'} />
                </td>
                <td className={`${managementCell} whitespace-nowrap text-right`}>
                  <TableActionGroup>
                    <TableIconAction label={`Chi tiết phòng ${room.name}`} aria-label={`Chi tiết phòng ${room.name}`}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />} onClick={() => detail.open({ roomId: room.id })} />
                    <TableIconAction label={`Sửa phòng ${room.name}`} aria-label={`Sửa phòng ${room.name}`}
                      icon={<Pencil className="h-4 w-4" aria-hidden="true" />} onClick={() => form.open({ roomId: room.id })} />
                    <TableIconAction label={`${active ? 'Ngừng sử dụng' : 'Sử dụng lại'} phòng ${room.name}`}
                      aria-label={`${active ? 'Ngừng sử dụng' : 'Sử dụng lại'} phòng ${room.name}`}
                      tone={active ? 'default' : 'accent'} disabled={write.pending}
                      icon={active ? <PauseCircle className="h-4 w-4" aria-hidden="true" /> : <PlayCircle className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => active ? setDeactivating(room) : setStatus(room, 'ACTIVE')} />
                  </TableActionGroup>
                </td>
              </tr>
            )
          })}
        </ManagementTable>
      )}
      {list.data && list.data.items.length > 0 && view === 'grid' && (
        <ul aria-label="Danh sách phòng" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 min-[90rem]:grid-cols-4">
          {list.data.items.map((room, index) => (
            <RoomCard key={`${room.id}-${room.imageUrls[0] ?? ''}`} room={room} index={index} busy={write.pending}
              onDetail={() => detail.open({ roomId: room.id })} onEdit={() => form.open({ roomId: room.id })}
              onStatus={() => room.status === 'ACTIVE' ? setDeactivating(room) : setStatus(room, 'ACTIVE')} />
          ))}
        </ul>
      )}
      <div className="overflow-hidden rounded-xl border border-border-default bg-bg-card backdrop-blur-md">
        <ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />
      </div>
      {form.current && (() => {
        const { key, value } = form.current
        const created = value.roomId === undefined
        return (
          <RoomFormDialog key={`form-${key}`} roomId={value.roomId} onClose={() => form.close(key)} onOutdated={list.reload}
            onSaved={(room) => {
              form.close(key)
              saved(created ? 'Đã thêm phòng' : 'Đã cập nhật phòng')
              // UC21 step 4: a new room opens its detail so equipment can be added next, unless
              // the user has moved on to another form or a room detail.
              if (created && form.isLatest(key)) detail.openIfIdle({ roomId: room.id })
            }} />
        )
      })()}
      {detail.current && (() => {
        const { key, value } = detail.current
        return <RoomDetailDialog key={`detail-${key}`} roomId={value.roomId} onClose={() => detail.close(key)} onChanged={saved} />
      })()}
      {deactivating && (
        <CatalogConfirm eyebrow="XÁC NHẬN THAY ĐỔI TRẠNG THÁI" title={`Ngừng sử dụng ${deactivating.name}?`}
          description="Phòng sẽ không chọn được cho lớp hoặc buổi mới. Các buổi đã xếp trong phòng giữ nguyên."
          confirmLabel="Ngừng sử dụng" onCancel={() => setDeactivating(undefined)}
          onConfirm={() => { setStatus(deactivating, 'INACTIVE'); setDeactivating(undefined) }} />
      )}
    </>
  )
}
