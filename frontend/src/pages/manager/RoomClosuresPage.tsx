import { useCallback, useState, type FormEvent } from 'react'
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
  'Phòng & loại chặn',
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
  const [startDate, setStartDate] = useState(initialStart.date)
  const [startTime, setStartTime] = useState(initialStart.time)
  const [endDate, setEndDate] = useState(initialEnd.date)
  const [endTime, setEndTime] = useState(initialEnd.time)
  const [reason, setReason] = useState(closure?.reason ?? '')
  const [validationError, setValidationError] = useState('')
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
    const startsAt = vnDateTimeToIso(startDate, startTime)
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

  const handlePreview = async () => {
    const range = validateRange()
    if (!range) return
    setPreviewError('')
    setPreviewing(true)
    try {
      const result = await previewRoomClosureConflicts({
        roomId: Number(roomId),
        startsAt: range.startsAt,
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
    const range = validateRange()
    if (!range) return
    void run(async () => {
      const trimmedReason = reason.trim() || null
      if (closure) {
        const updated = await updateRoomClosure(closure.id, {
          closureType,
          startsAt: range.startsAt,
          endsAt: range.endsAt,
          reason: trimmedReason,
        })
        onSaved(updated, true)
      } else {
        const created = await createRoomClosure({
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
      title={closure ? 'Sửa lịch chặn phòng' : 'Tạo lịch chặn phòng'}
      onClose={close}
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <CatalogWriteError message={error || validationError} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CatalogField label="Phòng tập" required>
            {(field) => (
              <Select
                {...field}
                value={roomId}
                disabled={Boolean(closure) || pending}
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

          <CatalogField label="Loại chặn phòng" required>
            {(field) => (
              <Select
                {...field}
                value={closureType}
                disabled={pending}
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
                value={startDate}
                disabled={pending}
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
                disabled={pending}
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
                disabled={pending}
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
                disabled={pending}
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
              value={reason}
              disabled={pending}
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
              isLoading={previewing}
              loadingText="Đang kiểm tra…"
              onClick={() => void handlePreview()}
            >
              Xem trước buổi trùng
            </Button>
          </div>
          {previewError && (
            <p role="alert" className="text-xs text-status-danger">
              {previewError}
            </p>
          )}
          {previewSessions !== null &&
            (previewSessions.length === 0 ? (
              <p className="text-xs text-status-success">
                Không có buổi học nào trùng với khoảng thời gian chặn phòng này.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-status-warning">
                  Phát hiện {previewSessions.length} buổi học bị ảnh hưởng. Sau khi lưu, hệ thống sẽ
                  mở danh sách để bạn đổi phòng, đổi giờ hoặc hủy từng buổi.
                </p>
                <ul className="max-h-36 space-y-1 overflow-y-auto text-xs text-text-secondary">
                  {previewSessions.map((s) => (
                    <li key={s.sessionId}>
                      • {s.className} (Buổi #{s.seqNo}) — {formatDateVn(s.startsAt)}{' '}
                      {formatTimeVn(s.startsAt)}–{formatTimeVn(s.endsAt)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>

        <CatalogFormActions
          pending={pending}
          blocked={previewing}
          submitLabel={closure ? 'Lưu thay đổi' : 'Lưu chặn phòng'}
          onCancel={close}
        />
      </form>
    </ManagementDialog>
  )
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
      title: isEdit ? 'Đã cập nhật lịch chặn phòng' : 'Đã tạo lịch chặn phòng',
    })
    closuresQuery.retry()
    if (saved.pendingAffectedSessionCount > 0) {
      setResolving(saved)
    }
  }

  const handleCancelClosure = (closure: RoomClosureDto) =>
    void write.run(async () => {
      await cancelRoomClosure(closure.id)
      showToast({ variant: 'success', title: 'Đã hủy lịch chặn phòng' })
      closuresQuery.retry()
    })

  return (
    <>
      <ManagementHeading
        title="Chặn Phòng"
        action={
          <Button onClick={() => setEditing({ open: true })}>Tạo lịch chặn phòng</Button>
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
        label="Danh sách lịch chặn phòng"
        headers={columns}
        busy={closuresQuery.resource.status === 'loading'}
        footer={
          <ManagementPagination page={page} totalCount={data?.totalCount} onPage={setPage} />
        }
      >
        {data?.items.length ? (
          data.items.map((closure) => {
            const typeMeta = getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType)
            const statusMeta = getEnumMeta(CLOSURE_STATUS_META, closure.status, closure.status)
            const isActive = closure.status === 'ACTIVE'
            return (
              <tr key={closure.id} className={managementRow}>
                <td className={`${managementCell} whitespace-nowrap`}>
                  <span className="block font-semibold text-text-primary">{closure.roomName}</span>
                  <span className="block text-xs text-text-muted">{typeMeta.label}</span>
                </td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>
                  <span className="block">{formatDateTimeVn(closure.startsAt)}</span>
                  <span className="block text-xs text-text-muted">
                    đến {formatDateTimeVn(closure.endsAt)}
                  </span>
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
                  <StatusDot
                    tone={isActive ? 'warning' : 'muted'}
                    textClassName="whitespace-nowrap"
                    label={statusMeta.label}
                  />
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
                        label={`Sửa lịch chặn ${closure.roomName}`}
                        aria-label={`Sửa lịch chặn ${closure.roomName}`}
                        icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setEditing({ open: true, closure })}
                      />
                      <TableIconAction
                        label={`Hủy lịch chặn ${closure.roomName}`}
                        aria-label={`Hủy lịch chặn ${closure.roomName}`}
                        tone="danger"
                        disabled={write.pending}
                        icon={<X className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setCancelling(closure)}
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
            unavailable="Danh sách lịch chặn phòng chưa khả dụng."
            onRetry={closuresQuery.retry}
            empty={
              isFiltered
                ? 'Không có lịch chặn phòng phù hợp với bộ lọc.'
                : 'Chưa có lịch chặn phòng nào.'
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
          subtitle={`Khoảng chặn: ${formatDateTimeVn(resolving.startsAt)} – ${formatDateTimeVn(resolving.endsAt)}. Chuyển phòng, đổi giờ hoặc hủy từng buổi trùng lịch.`}
          rooms={rooms}
          onClose={() => setResolving(null)}
          onResolved={closuresQuery.retry}
        />
      )}

      {cancelling && (
        <CatalogConfirm
          eyebrow="XÁC NHẬN HỦY CHẶN PHÒNG"
          title={`Hủy lịch chặn ${cancelling.roomName}?`}
          description={`Phòng sẽ mở lại trong khoảng ${formatDateTimeVn(cancelling.startsAt)} – ${formatDateTimeVn(cancelling.endsAt)}. Các buổi học đã chuyển phòng hoặc đã hủy trước đó sẽ không tự hoàn lại.`}
          confirmLabel="Hủy chặn phòng"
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
