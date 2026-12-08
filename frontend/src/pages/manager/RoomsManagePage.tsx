import { useCallback, useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementHeading, ManagementPagination } from '@/components/management/ManagementTable'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { getRoom, listAll, listRooms, listSports, updateRoom } from '@/features/catalog/api/catalogApi'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import { CatalogFilterBar, CatalogWriteError } from '@/features/catalog/components/CatalogControls'
import { RoomDetailDialog } from '@/features/catalog/components/RoomDetailDialog'
import { RoomFormDialog } from '@/features/catalog/components/RoomFormDialog'
import { RoomImage } from '@/features/catalog/components/RoomImage'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import { useFormInstance } from '@/features/catalog/hooks/useFormInstance'
import { toRoomInput } from '@/features/catalog/schemas/catalogRecords'
import type { RoomListItemDto } from '@/features/catalog/types/catalog.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'

function RoomCard({ room, busy, onDetail, onEdit, onStatus }: {
  room: RoomListItemDto
  busy: boolean
  onDetail: () => void
  onEdit: () => void
  onStatus: () => void
}) {
  const total = room.equipments.reduce((sum, item) => sum + item.totalQty, 0)
  const broken = room.equipments.reduce((sum, item) => sum + item.brokenQty, 0)
  const active = room.status === 'ACTIVE'

  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded border border-border-divider bg-[#14161b]">
      <RoomImage src={room.imageUrls[0]} alt="" className="h-[140px] w-full" />
      <div className="flex grow flex-col gap-2 p-4 text-xs">
        <h2 className="break-words font-display text-[15px] font-bold leading-tight">{room.name}</h2>
        <StatusDot tone={active ? 'success' : 'muted'} textClassName="text-text-secondary" label={active ? 'Hoạt động' : 'Ngừng sử dụng'} />
        <p className="text-text-secondary">Môn: {room.sports.map((sport) => sport.name).join(', ') || '—'}</p>
        <p className="text-text-muted">
          Sức chứa: {room.capacity} người · {total} thiết bị{broken > 0 && ` (${broken} đang hỏng)`}
        </p>
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <Button variant="secondary" aria-label={`Chi tiết phòng ${room.name}`} onClick={onDetail}>Chi tiết</Button>
          <Button variant="secondary" aria-label={`Sửa phòng ${room.name}`} onClick={onEdit}>Sửa</Button>
          <Button variant="ghost" disabled={busy} aria-label={`${active ? 'Ngừng sử dụng' : 'Sử dụng lại'} phòng ${room.name}`}
            onClick={onStatus}>{active ? 'Ngừng sử dụng' : 'Sử dụng lại'}</Button>
        </div>
      </div>
    </li>
  )
}

export function RoomsManagePage() {
  const { showToast } = useToast()
  const list = useCatalogList(listRooms, { status: '', sportId: undefined as number | undefined })
  const loadSports = useCallback((signal: AbortSignal) => listAll(listSports, signal), [])
  const sports = useManagementQuery(loadSports, { auxiliary: true })
  const form = useFormInstance<{ roomId?: number }>()
  const detail = useFormInstance<{ roomId: number }>()
  const [deactivating, setDeactivating] = useState<RoomListItemDto>()
  const write = useCatalogMutation()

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
      <ManagementHeading title="Quản lý phòng tập"
        description="Không gian tập, môn được phép tổ chức, sức chứa tối đa, thiết bị và lịch chặn phòng."
        action={<Button onClick={() => form.open({})}>Thêm phòng mới</Button>} />
      <CatalogFilterBar label="Tìm phòng" placeholder="Tìm theo tên, loại hoặc vị trí…" searchText={list.searchText}
        onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear}>
        <select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
          onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
          <option value="">Tất cả môn</option>
          {sports.resource.status === 'ready' && sports.resource.data.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
        </select>
        <select aria-label="Trạng thái phòng" className={managementControl} value={list.query.status}
          onChange={(event) => list.setFilter({ status: event.target.value })}>
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Hoạt động</option>
          <option value="INACTIVE">Ngừng sử dụng</option>
        </select>
      </CatalogFilterBar>
      {sports.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc môn" description={sports.resource.message}
          actionLabel="Thử lại" onAction={sports.retry} />
      )}
      <CatalogWriteError message={write.error} />
      {list.resource.status === 'loading' && <p role="status" className="text-sm text-text-muted">Đang tải danh sách phòng…</p>}
      {list.resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được danh sách phòng" description={list.resource.message}
          actionLabel="Thử lại" onAction={list.reload} />
      )}
      {list.data && !list.data.items.length && (
        <p role="status" className="rounded border border-border-divider px-4 py-10 text-sm text-text-secondary">
          {list.isFiltered ? 'Không có phòng phù hợp với bộ lọc.' : 'Chưa có phòng nào.'}
        </p>
      )}
      {list.data && list.data.items.length > 0 && (
        <ul aria-label="Danh sách phòng" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 min-[90rem]:grid-cols-4">
          {list.data.items.map((room) => (
            <RoomCard key={`${room.id}-${room.imageUrls[0] ?? ''}`} room={room} busy={write.pending}
              onDetail={() => detail.open({ roomId: room.id })} onEdit={() => form.open({ roomId: room.id })}
              onStatus={() => room.status === 'ACTIVE' ? setDeactivating(room) : setStatus(room, 'ACTIVE')} />
          ))}
        </ul>
      )}
      <div className="overflow-hidden rounded border border-border-divider">
        <ManagementPagination page={list.query.page} totalCount={list.data?.totalCount} onPage={list.setPage} />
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
