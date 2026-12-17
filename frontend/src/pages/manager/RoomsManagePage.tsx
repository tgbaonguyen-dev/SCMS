import { CatalogButton } from '@/features/catalog/components/CatalogOptions'
import { useCallback, useState } from 'react'
import { Eye, PauseCircle, Pencil, PlayCircle } from 'lucide-react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import {
  ManagementHeading,
  ManagementPagination,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementControl } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { CardGridSkeleton } from '@/components/ui/Skeleton'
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
import { Select } from '@/components/ui/Select'

function RoomCard({ room, index, busy, onDetail, onEdit, onStatus }: {
  room: RoomListItemDto
  index: number
  busy: boolean
  onDetail: () => void
  onEdit: () => void
  onStatus: () => void
}) {
  const total = room.equipments.reduce((sum, item) => sum + item.totalQty, 0)
  const broken = room.equipments.reduce((sum, item) => sum + item.brokenQty, 0)
  const active = room.status === 'ACTIVE'

  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.24) }}
      className="h-full min-w-0"
    >
      <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md transition-colors hover:border-white/[0.16]">
        {room.imageUrls[0] && (
          <RoomImage src={room.imageUrls[0]} alt="" className="aspect-[16/10] w-full shrink-0" />
        )}
        <div className="flex min-w-0 grow flex-col gap-2.5 p-4 text-xs">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 break-words font-display text-[15px] font-bold leading-snug text-text-primary">
              {room.name}
            </h2>
            <StatusDot
              tone={active ? 'success' : 'muted'}
              textClassName="shrink-0 whitespace-nowrap text-text-secondary"
              label={active ? 'Hoạt động' : 'Ngừng sử dụng'}
            />
          </div>
          <div className="flex flex-col gap-1">
            <p className="break-words text-text-secondary">
              Môn: {room.sports.map((sport) => sport.name).join(', ') || '—'}
            </p>
            <p className="tabular-nums text-text-muted">
              Sức chứa: {room.capacity} người
              {total > 0 && ` · ${total} thiết bị`}
              {broken > 0 && ` (${broken} đang hỏng)`}
            </p>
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
      <ManagementHeading title="Phòng Tập"
        action={<div className="flex flex-wrap gap-2">
          <CatalogButton catalog="room-types" onChanged={list.reload} />
          <Button data-testid="create-room" onClick={() => form.open({})}>Thêm phòng mới</Button>
        </div>} />
      <div className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-3.5 backdrop-blur-md">
        <CatalogFilterBar label="Tìm phòng" placeholder="Tìm theo tên, loại hoặc vị trí…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear}>
          <Select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
            onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
            <option value="">Tất cả môn</option>
            {sports.resource.status === 'ready' && sports.resource.data.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
          </Select>
          <Select aria-label="Trạng thái phòng" className={managementControl} value={list.query.status}
            onChange={(event) => list.setFilter({ status: event.target.value })}>
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Hoạt động</option>
            <option value="INACTIVE">Ngừng sử dụng</option>
          </Select>
        </CatalogFilterBar>
      </div>
      {sports.resource.status === 'error' && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc môn" description={sports.resource.message}
          actionLabel="Thử lại" onAction={sports.retry} />
      )}
      <CatalogWriteError message={write.error} />
      {list.resource.status === 'loading' && (
        <CardGridSkeleton count={3} columns={3} label="Đang tải danh sách phòng…" />
      )}
      {list.resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được danh sách phòng" description={list.resource.message}
          actionLabel="Thử lại" onAction={list.reload} />
      )}
      {list.data && !list.data.items.length && (
        <p role="status" className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 px-4 py-10 text-center text-sm text-text-secondary backdrop-blur-md">
          {list.isFiltered ? 'Không có phòng phù hợp với bộ lọc.' : 'Chưa có phòng nào.'}
        </p>
      )}
      {list.data && list.data.items.length > 0 && (
        <ul aria-label="Danh sách phòng" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 min-[90rem]:grid-cols-4">
          {list.data.items.map((room, index) => (
            <RoomCard key={`${room.id}-${room.imageUrls[0] ?? ''}`} room={room} index={index} busy={write.pending}
              onDetail={() => detail.open({ roomId: room.id })} onEdit={() => form.open({ roomId: room.id })}
              onStatus={() => room.status === 'ACTIVE' ? setDeactivating(room) : setStatus(room, 'ACTIVE')} />
          ))}
        </ul>
      )}
      <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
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
