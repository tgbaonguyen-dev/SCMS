import { planComplete } from '@/features/catalog/schemas/closurePlan'
import { ClosurePlan } from '@/features/catalog/components/ClosurePlan'
import type { SessionAction } from '@/features/catalog/types/closure.types'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { Eye, Pencil, X } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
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
import {
  managementCell,
  managementControl,
  managementRow,
} from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { listAll, listRooms } from '@/features/catalog/api/catalogApi'
import {
  cancelRoomClosure,
  createRoomClosure,
  listRoomClosures,
  previewRoomClosureConflicts,
  splitIsoToVnDateTime,
  updateRoomClosure,
  vnDateTimeToIso,
} from '@/features/catalog/api/closureApi'
import { AffectedSessionsDialog } from '@/features/catalog/components/AffectedSessionsDialog'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import {
  CatalogField,
  CatalogFormActions,
  CatalogWriteError,
} from '@/features/catalog/components/CatalogControls'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import type { RoomListItemDto } from '@/features/catalog/types/catalog.types'
import type {
  AffectedSessionDto,
  ClosureType,
  RoomClosureDto,
} from '@/features/catalog/types/closure.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { formatDateTimeVn, formatDateVn, formatTimeVn, todayIsoVn } from '@/utils/date'
import { CLOSURE_STATUS_META, CLOSURE_TYPE_META, getEnumMeta } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

const columns = [
  'Phòng & loại khóa',
  'Khoảng thời gian',
  'Ghi chú',
  'Buổi bị ảnh hưởng',
  'Trạng thái',
  'Thao tác',
]

function RoomClosureFormDialog({
  closure,
  rooms,
  onClose,
  onSaved,
}: {
  closure?: RoomClosureDto
  rooms: readonly RoomListItemDto[]
  onClose: () => void
  onSaved: (saved: RoomClosureDto, isEdit: boolean) => void
}) {
  const initialStart = closure
    ? splitIsoToVnDateTime(closure.startsAt)
    : { date: todayIsoVn(), time: '08:00' }
  const initialEnd = closure
    ? splitIsoToVnDateTime(closure.endsAt)
    : { date: todayIsoVn(), time: '12:00' }

  const activeRooms = rooms.filter((r) => r.status === 'ACTIVE' || r.id === closure?.roomId)
  const [roomId, setRoomId] = useState(
    closure ? String(closure.roomId) : activeRooms[0] ? String(activeRooms[0].id) : '',
  )
  const [closureType, setClosureType] = useState<ClosureType>(closure?.closureType ?? 'MAINTENANCE')
  const [startNow,setStartNow] = useState(false)
  const [startDate, setStartDate] = useState(initialStart.date)
  const [startTime, setStartTime] = useState(initialStart.time)
  const [endDate, setEndDate] = useState(initialEnd.date)
  const [endTime, setEndTime] = useState(initialEnd.time)
  const [reason, setReason] = useState(closure?.reason ?? '')
  const [validationError, setValidationError] = useState('')
  const [actions, setActions] = useState<SessionAction[]>([])
  const [previewSessions, setPreviewSessions] = useState<AffectedSessionDto[] | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const { pending, error, run } = useCatalogMutation()

  const close = () => {
    if (!pending && !previewing) onClose()
  }

  const validateRange = (): { startsAt: string; endsAt: string } | null => {
    if (!roomId) {
      setValidationError('Vui lòng chọn phòng tập.')
      return null
    }
    if (!startDate || !startTime || !endDate || !endTime) {
      setValidationError('Vui lòng chọn đầy đủ thời điểm bắt đầu và kết thúc.')
      return null
    }
    const unchanged = closure && startDate === initialStart.date && startTime === initialStart.time
    const startsAt = startNow ? new Date().toISOString()
      : unchanged ? closure.startsAt : vnDateTimeToIso(startDate, startTime)
    if (!unchanged && !startNow && Date.parse(startsAt) < Date.now()) {
      setValidationError('Chọn thời điểm trong tương lai hoặc Bắt đầu ngay.')
      return null
    }
    const endsAt = vnDateTimeToIso(endDate, endTime)
    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      setValidationError('Thời điểm kết thúc phải sau thời điểm bắt đầu.')
      return null
    }
    if (reason.trim().length > 2000) {
      setValidationError('Ghi chú không được vượt quá 2.000 ký tự.')
      return null
    }
    setValidationError('')
    return { startsAt, endsAt }
  }

  const handlePreview = async (after?: string) => {
    const range = validateRange()
    if (!range) return
    if (after && Date.parse(after) >= Date.parse(range.endsAt)) {
      setValidationError('Hãy chọn thời điểm kết thúc sau khi buổi học kết thúc.')
      return
    }
    setActions([])
    setPreviewSessions(null)
    setPreviewError('')
    setPreviewing(true)
    try {
      const result = await previewRoomClosureConflicts({
        roomId: Number(roomId),
        startNow: startNow && !after,
        startsAt: after ?? range.startsAt,
        endsAt: range.endsAt,
      })
      setPreviewSessions(result.affectedSessions ?? [])
    } catch (err) {
      setPreviewError(
        err instanceof ApiError ? err.message : 'Không thể kiểm tra buổi trùng lịch.',
      )
    } finally {
      setPreviewing(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!planComplete(previewSessions, actions, 'room')) return
    const range = validateRange()
    if (!range) return
    void run(async () => {
      const trimmedReason = reason.trim() || null
      if (closure) {
        const updated = await updateRoomClosure(closure.id, {
          sessionActions: actions,
          closureType,
          startsAt: range.startsAt,
          endsAt: range.endsAt,
          reason: trimmedReason,
        })
        onSaved(updated, true)
      } else {
        const created = await createRoomClosure({
          startNow,
          sessionActions: actions,
          roomId: Number(roomId),
          closureType,
          startsAt: range.startsAt,
          endsAt: range.endsAt,
          reason: trimmedReason,
        })
        onSaved(created, false)
      }
    })
  }

  return (
    <ManagementDialog
      title={closure ? 'Sửa lịch khóa phòng' : 'Tạo lịch khóa phòng'}
      onClose={close}
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <CatalogWriteError message={error || validationError} />
        {!closure && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" disabled={pending || previewing} checked={startNow} onChange={e => {setStartNow(e.target.checked); setPreviewSessions(null)}} />
          Bắt đầu ngay (dùng giờ máy chủ)
        </label>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CatalogField label="Phòng tập" required>
            {(field) => (
              <Select
                {...field}
                data-testid="closure-room"
                value={roomId}
                disabled={Boolean(closure) || pending || previewing}
                onChange={(e) => {
                  setRoomId(e.target.value)
                  setPreviewSessions(null)
                }}
              >
                <option value="">Chọn phòng</option>
                {activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            )}
          </CatalogField>

          <CatalogField label="Loại khóa phòng" required>
            {(field) => (
              <Select
                {...field}
                value={closureType}
                disabled={pending || previewing}
                onChange={(e) => setClosureType(e.target.value as ClosureType)}
              >
                <option value="MAINTENANCE">Bảo trì</option>
                <option value="EVENT">Sự kiện</option>
                <option value="OTHER">Khác</option>
              </Select>
            )}
          </CatalogField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CatalogField label="Ngày bắt đầu" required>
            {(field) => (
              <DatePicker
                {...field}
                data-testid="closure-start-date"
                value={startDate}
                disabled={pending || previewing || startNow}
                onChange={(e) => {
                  setStartDate(e.target.value)
                  if (endDate && e.target.value > endDate) setEndDate(e.target.value)
                  setPreviewSessions(null)
                }}
              />
            )}
          </CatalogField>

          <CatalogField label="Giờ bắt đầu (24h)" required>
            {(field) => (
              <input
                {...field}
                type="time"
                value={startTime}
                disabled={pending || previewing || startNow}
                onChange={(e) => {
                  setStartTime(e.target.value)
                  setPreviewSessions(null)
                }}
              />
            )}
          </CatalogField>

          <CatalogField label="Ngày kết thúc" required>
            {(field) => (
              <DatePicker
                {...field}
                value={endDate}
                min={startDate || undefined}
                disabled={pending || previewing}
                onChange={(e) => {
                  setEndDate(e.target.value)
                  setPreviewSessions(null)
                }}
              />
            )}
          </CatalogField>

          <CatalogField label="Giờ kết thúc (24h)" required>
            {(field) => (
              <input
                {...field}
                type="time"
                value={endTime}
                disabled={pending || previewing}
                onChange={(e) => {
                  setEndTime(e.target.value)
                  setPreviewSessions(null)
                }}
              />
            )}
          </CatalogField>
        </div>

        <CatalogField label="Ghi chú lý do">
          {(field) => (
            <textarea
              {...field}
              rows={3}
              maxLength={2000}
              data-testid="closure-note"
              value={reason}
              disabled={pending || previewing}
              placeholder="Ví dụ: Bảo trì hệ thống điều hòa, tổ chức giải đấu nội bộ…"
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </CatalogField>

        {/* Step 1: Preview conflicting sessions before saving */}
        <div className="flex flex-col gap-2 rounded-[8px] border border-white/[0.08] bg-white/[0.03] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-primary">
              Bước 1 · Kiểm tra buổi học trùng lịch
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              isLoading={previewing}
              loadingText="Đang kiểm tra…"
              data-testid="preview-closure" onClick={() => void handlePreview()}
            >
              Xem trước buổi trùng
            </Button>
          </div>
          {previewError && (
            <p role="alert" className="text-xs text-status-danger">
              {previewError}
            </p>
          )}
          {previewSessions && <ClosurePlan sessions={previewSessions} rooms={rooms} actions={actions} onChange={setActions}
            blocked={{start:startNow ? 0 : Date.parse(vnDateTimeToIso(startDate,startTime)), end:Date.parse(vnDateTimeToIso(endDate,endTime)), roomId:Number(roomId)}}
            onStartAfter={endsAt => {
              const next = splitIsoToVnDateTime(endsAt)
              setStartNow(false)
              setStartDate(next.date)
              setStartTime(next.time)
              setPreviewSessions(null)
              void handlePreview(endsAt)
            }} />}
        </div>

        <CatalogFormActions
          pending={pending}
          blocked={previewing || !planComplete(previewSessions, actions, 'room')}
          submitLabel={closure ? 'Lưu thay đổi' : 'Lưu lịch khóa phòng'}
          onCancel={close}
        />
      </form>
    </ManagementDialog>
  )
}

function ClosureStatus({ closure }: { closure: RoomClosureDto }) {
  const [now, setNow] = useState(Date.now)
  const startsAt = Date.parse(closure.startsAt)
  const endsAt = Date.parse(closure.endsAt)
  const active = closure.status === 'ACTIVE'
  const nextChange = now < startsAt ? startsAt : endsAt

  useEffect(() => {
    if (!active || nextChange <= now) return
    const delay = Math.min(Math.max(nextChange - Date.now(), 0), 86_400_000)
    const timer = window.setTimeout(() => setNow(Date.now()), delay)
    return () => window.clearTimeout(timer)
  }, [active, nextChange, now])

  if (!active) {
    const status = getEnumMeta(CLOSURE_STATUS_META, closure.status, closure.status)
    return <StatusDot tone="muted" label={status.label} />
  }
  if (now < startsAt) return <StatusDot tone="info" label="Đã lên lịch" />
  if (now < endsAt) return <StatusDot tone="warning" label="Đang khóa" />
  return <StatusDot tone="muted" label="Đã kết thúc" />
}

export function RoomClosuresPage() {
  const { showToast } = useToast()
  const [roomFilter, setRoomFilter] = useState<number | undefined>(undefined)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [page, setPage] = useState(1)

  const [editing, setEditing] = useState<{ open: boolean; closure?: RoomClosureDto }>({
    open: false,
  })
  const [resolving, setResolving] = useState<RoomClosureDto | null>(null)
  const [cancelling, setCancelling] = useState<RoomClosureDto | null>(null)
  const write = useCatalogMutation()

  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const roomsQuery = useManagementQuery(loadRooms, { auxiliary: true })
  const rooms = roomsQuery.resource.status === 'ready' ? roomsQuery.resource.data : []

  const loadClosures = useCallback(
    (signal: AbortSignal) =>
      listRoomClosures(
        {
          roomId: roomFilter,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          page,
        },
        signal,
      ),
    [fromDate, page, roomFilter, toDate],
  )
  const closuresQuery = useManagementQuery(loadClosures)
  const data = closuresQuery.resource.status === 'ready' ? closuresQuery.resource.data : undefined
  const isFiltered = Boolean(roomFilter || fromDate || toDate)

  const clearFilters = () => {
    setRoomFilter(undefined)
    setFromDate('')
    setToDate('')
    setPage(1)
  }

  const handleSaved = (saved: RoomClosureDto, isEdit: boolean) => {
    setEditing({ open: false })
    write.clearError()
    showToast({
      variant: 'success',
      title: isEdit ? 'Đã cập nhật lịch khóa phòng' : 'Đã tạo lịch khóa phòng',
    })
    closuresQuery.retry()
    if (saved.pendingAffectedSessionCount > 0) {
      setResolving(saved)
    }
  }

  const handleCancelClosure = (closure: RoomClosureDto) =>
    void write.run(async () => {
      await cancelRoomClosure(closure.id)
      showToast({ variant: 'success', title: 'Đã hủy lịch khóa phòng' })
      closuresQuery.retry()
    })

  return (
    <>
      <ManagementHeading
        title="Khóa Phòng"
        action={
          <Button data-testid="new-closure" disabled={roomsQuery.resource.status !== 'ready' || !rooms.some(room => room.status === 'ACTIVE')} onClick={() => setEditing({ open: true })}>Tạo lịch khóa phòng</Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
        <label className="flex flex-col gap-1 text-xs text-text-secondary">
          <span>Phòng tập</span>
          <Select
            aria-label="Lọc theo phòng tập"
            className={managementControl}
            value={roomFilter ?? ''}
            onChange={(e) => {
              setRoomFilter(e.target.value ? Number(e.target.value) : undefined)
              setPage(1)
            }}
          >
            <option value="">Tất cả phòng</option>
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-text-secondary">
          <span>Từ ngày</span>
          <DatePicker
            aria-label="Từ ngày"
            className={managementControl}
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value)
              setPage(1)
            }}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-text-secondary">
          <span>Đến ngày</span>
          <DatePicker
            aria-label="Đến ngày"
            min={fromDate || undefined}
            className={managementControl}
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value)
              setPage(1)
            }}
          />
        </label>

        {isFiltered && (
          <Button variant="ghost" onClick={clearFilters}>
            Xóa bộ lọc
          </Button>
        )}
      </div>

      {roomsQuery.resource.status === 'error' && (
        <InlineBanner
          variant="warning"
          title="Chưa tải được danh sách phòng"
          description={roomsQuery.resource.message}
          actionLabel="Thử lại"
          onAction={roomsQuery.retry}
        />
      )}

      <CatalogWriteError message={write.error} />

      <ManagementTable
        label="Danh sách lịch khóa phòng"
        headers={columns}
        busy={closuresQuery.resource.status === 'loading'}
        footer={(page > 1 || (data && data.totalCount > MANAGEMENT_PAGE_SIZE)) && (
          <ManagementPagination page={page} totalCount={data?.totalCount} onPage={setPage} />
        )}
      >
        {data?.items.length ? (
          data.items.map((closure) => {
            const typeMeta = getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType)
            const isActive = closure.status === 'ACTIVE'
            return (
              <tr key={closure.id} className={managementRow}>
                <td className={`${managementCell} whitespace-nowrap`}>
                  <span className="block font-semibold text-text-primary">{closure.roomName}</span>
                  <span className="block text-xs text-text-muted">{typeMeta.label}</span>
                </td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>
                  {formatDateTimeVn(closure.startsAt)} - {formatDateVn(closure.startsAt) === formatDateVn(closure.endsAt)
                    ? formatTimeVn(closure.endsAt)
                    : formatDateTimeVn(closure.endsAt)}
                </td>
                <td className={`${managementCell} min-w-[200px] max-w-[360px] leading-[1.5]`}>
                  <span className="line-clamp-2 text-text-secondary">
                    {closure.reason || '—'}
                  </span>
                </td>
                <td className={`${managementCell} whitespace-nowrap`}>
                  {!isActive ? (
                    <span className="text-text-muted">—</span>
                  ) : closure.pendingAffectedSessionCount > 0 ? (
                    <StatusDot
                      tone="warning"
                      textClassName="whitespace-nowrap"
                      label={`Cần xử lý ${closure.pendingAffectedSessionCount} buổi`}
                    />
                  ) : (
                    <StatusDot tone="success" textClassName="whitespace-nowrap" label="Không có buổi trùng" />
                  )}
                </td>
                <td className={`${managementCell} whitespace-nowrap`}>
                  <ClosureStatus closure={closure} />
                </td>
                <td className={`${managementCell} whitespace-nowrap text-right`}>
                  {isActive && (
                    <TableActionGroup>
                      <TableIconAction
                        label={
                          closure.pendingAffectedSessionCount > 0
                            ? `Xử lý buổi (${closure.pendingAffectedSessionCount})`
                            : 'Buổi ảnh hưởng'
                        }
                        aria-label={
                          closure.pendingAffectedSessionCount > 0
                            ? `Xử lý buổi (${closure.pendingAffectedSessionCount})`
                            : 'Buổi ảnh hưởng'
                        }
                        tone={closure.pendingAffectedSessionCount > 0 ? 'accent' : 'default'}
                        icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setResolving(closure)}
                      />
                      <TableIconAction
                        label={`Sửa lịch khóa ${closure.roomName}`}
                        aria-label={`Sửa lịch khóa ${closure.roomName}`}
                        icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        data-testid={`edit-closure-${closure.id}`} onClick={() => setEditing({ open: true, closure })}
                      />
                      <TableIconAction
                        label={`Hủy lịch khóa ${closure.roomName}`}
                        aria-label={`Hủy lịch khóa ${closure.roomName}`}
                        tone="danger"
                        disabled={write.pending}
                        icon={<X className="h-4 w-4" aria-hidden="true" />}
                        data-testid={`remove-closure-${closure.id}`} onClick={() => setCancelling(closure)}
                      />
                    </TableActionGroup>
                  )}
                </td>
              </tr>
            )
          })
        ) : (
          <ManagementTableState
            columns={columns.length}
            resource={closuresQuery.resource}
            unavailable="Danh sách lịch khóa phòng chưa khả dụng."
            onRetry={closuresQuery.retry}
            empty={
              isFiltered
                ? 'Không có lịch khóa phòng phù hợp với bộ lọc.'
                : 'Chưa có lịch khóa phòng nào.'
            }
            onClear={isFiltered ? clearFilters : undefined}
          />
        )}
      </ManagementTable>

      {editing.open && (
        <RoomClosureFormDialog
          closure={editing.closure}
          rooms={rooms}
          onClose={() => setEditing({ open: false })}
          onSaved={handleSaved}
        />
      )}

      {resolving && (
        <AffectedSessionsDialog
          kind="room"
          closureId={resolving.id}
          closedRoomId={resolving.roomId}
          title={`Xử lý buổi bị ảnh hưởng · ${resolving.roomName}`}
          subtitle={`Khoảng khóa: ${formatDateTimeVn(resolving.startsAt)} – ${formatDateTimeVn(resolving.endsAt)}. Chuyển phòng, đổi giờ hoặc hủy từng buổi trùng lịch.`}
          rooms={rooms}
          onClose={() => setResolving(null)}
          onResolved={closuresQuery.retry}
        />
      )}

      {cancelling && (
        <CatalogConfirm
          eyebrow="XÁC NHẬN HỦY KHÓA PHÒNG"
          title={`Hủy lịch khóa ${cancelling.roomName}?`}
          description={`Phòng sẽ mở lại trong khoảng ${formatDateTimeVn(cancelling.startsAt)} – ${formatDateTimeVn(cancelling.endsAt)}. Các buổi học đã chuyển phòng hoặc đã hủy trước đó sẽ không tự hoàn lại.`}
          confirmLabel="Hủy lịch khóa phòng"
          onCancel={() => setCancelling(null)}
          onConfirm={() => {
            handleCancelClosure(cancelling)
            setCancelling(null)
          }}
        />
      )}
    </>
  )
}
