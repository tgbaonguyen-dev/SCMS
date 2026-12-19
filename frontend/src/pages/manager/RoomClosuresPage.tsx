import { TimeField } from '@/components/ui/TimeField'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { StatusFilter } from '@/components/management/StatusFilter'
import { normalizeTimeInput } from '@/utils/date'
import { planComplete } from '@/features/catalog/schemas/closurePlan'
import { useClosureChecks } from '@/features/catalog/hooks/useClosureChecks'
import { ClosurePlan } from '@/features/catalog/components/ClosurePlan'
import type { SessionAction } from '@/features/catalog/types/closure.types'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Eye, Pencil, X } from 'lucide-react'
import { StatusBadge } from '@/components/domain/StatusBadge'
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
import { formatDateTimeVn, todayIsoVn } from '@/utils/date'
import { CLOSURE_STATUS_META, CLOSURE_TYPE_META, getEnumMeta } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'
import { CatalogFilterBar } from '@/features/catalog/components/CatalogControls'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { DatePicker } from '@/components/ui/DatePicker'

const fetchClosures = (
  query: { roomId: string; fromDate: string; toDate: string; status: string; closureType: string; impact: string; page: number; pageSize: number },
  signal: AbortSignal,
) => listRoomClosures({
  roomId: query.roomId ? Number(query.roomId) : undefined,
  fromDate: query.fromDate || undefined,
  toDate: query.toDate || undefined,
  page: query.page,
  pageSize: query.pageSize,
}, signal)

/** Locking now, then scheduled, then ended, then cancelled. */
function closureRank(closure: RoomClosureDto): number {
  if (closure.status !== 'ACTIVE') return 3
  const now = Date.now()
  if (now < Date.parse(closure.startsAt)) return 1
  return now < Date.parse(closure.endsAt) ? 0 : 2
}

const CLOSURE_LOCAL = {
  clientKeys: ['status', 'closureType', 'impact'],
  matches: (closure: RoomClosureDto, filters: Record<string, string>) =>
    (!filters.status || String(closureRank(closure)) === filters.status)
    && (!filters.closureType || closure.closureType === filters.closureType)
    && (!filters.impact || (filters.impact === 'PENDING') === (closure.status === 'ACTIVE' && closure.pendingAffectedSessionCount > 0)),
  searchText: (closure: RoomClosureDto) =>
    `${closure.roomName} ${getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType).label} ${closure.reason ?? ''}`,
  sorts: [
    dateSort<RoomClosureDto>('start-newest', 'Bắt đầu: mới nhất', (closure) => closure.startsAt, 'desc'),
    dateSort<RoomClosureDto>('start-oldest', 'Bắt đầu: sớm nhất', (closure) => closure.startsAt, 'asc'),
    dateSort<RoomClosureDto>('end-oldest', 'Kết thúc: sớm nhất', (closure) => closure.endsAt, 'asc'),
    dateSort<RoomClosureDto>('end-newest', 'Kết thúc: muộn nhất', (closure) => closure.endsAt, 'desc'),
    textSort<RoomClosureDto>('type-asc', 'Loại khóa A → Z', (closure) => getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType).label),
    textSort<RoomClosureDto>('type-desc', 'Loại khóa Z → A', (closure) => getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType).label, 'desc'),
    textSort<RoomClosureDto>('room-asc', 'Phòng A → Z', (closure) => closure.roomName),
    textSort<RoomClosureDto>('room-desc', 'Phòng Z → A', (closure) => closure.roomName, 'desc'),
    numberSort<RoomClosureDto>('affected-desc', 'Nhiều buổi bị ảnh hưởng nhất', (closure) => closure.pendingAffectedSessionCount, 'desc'),
    numberSort<RoomClosureDto>('affected-asc', 'Ít buổi bị ảnh hưởng nhất', (closure) => closure.pendingAffectedSessionCount),
  ],
  columnSorts: {
    Phòng: { asc: 'room-asc', desc: 'room-desc' },
    'Loại khóa': { asc: 'type-asc', desc: 'type-desc' },
    'Bắt đầu': { asc: 'start-oldest', desc: 'start-newest', first: 'desc' as const },
    'Kết thúc': { asc: 'end-oldest', desc: 'end-newest' },
    'Buổi bị ảnh hưởng': { asc: 'affected-asc', desc: 'affected-desc', first: 'desc' as const },
  },
}

const columns = [
  'Phòng',
  // The type is also a filter and shows in the detail dialog, so it gives way first on narrower screens.
  { label: 'Loại khóa', className: 'hidden 2xl:table-cell' },
  'Bắt đầu',
  'Kết thúc',
  'Buổi bị ảnh hưởng',
  'Trạng thái',
  { label: 'Thao tác', align: 'right' },
] as const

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
  const checks = useClosureChecks(previewSessions, actions)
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
    const starts = normalizeTimeInput(startTime)
    const ends = normalizeTimeInput(endTime)
    if ((!startNow && (!startDate || !starts)) || !endDate || !ends) {
      setValidationError('Chọn ngày và nhập giờ hợp lệ từ 00:00 đến 23:59.')
      return null
    }
    const unchanged = closure && startDate === initialStart.date && starts === initialStart.time
    const startsAt = startNow ? new Date().toISOString()
      : unchanged ? closure.startsAt : vnDateTimeToIso(startDate, starts ?? '')
    if (!unchanged && !startNow && Date.parse(startsAt) < Date.now()) {
      setValidationError('Chọn thời điểm trong tương lai hoặc Bắt đầu ngay.')
      return null
    }
    const endsAt = vnDateTimeToIso(endDate, ends)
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
    if (!planComplete(previewSessions, actions, 'room', checks)) return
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
      size="wide"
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

          <CatalogField label="Giờ bắt đầu" required>
            {(field) => (
              <TimeField
                {...field}
                required
                value={startTime}
                disabled={pending || previewing || startNow}
                onValueChange={(value) => {
                  setStartTime(value)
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

          <CatalogField label="Giờ kết thúc" required>
            {(field) => (
              <TimeField
                {...field}
                required
                value={endTime}
                disabled={pending || previewing}
                onValueChange={(value) => {
                  setEndTime(value)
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
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary">Kiểm tra buổi học bị ảnh hưởng</p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {previewSessions === null
                  ? 'Bấm “Xem trước buổi trùng” để biết những buổi học rơi vào thời gian khóa phòng. Bạn cần xem trước rồi mới lưu được.'
                  : previewSessions.length === 0
                    ? 'Không có buổi học nào trùng. Bạn có thể lưu lịch khóa phòng.'
                    : 'Chọn cách xử lý cho từng buổi trùng bên dưới, rồi lưu.'}
              </p>
            </div>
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
          {previewSessions && <ClosurePlan sessions={previewSessions} rooms={rooms} actions={actions} onChange={setActions} checks={checks}
            blocked={{
              start: startNow ? 0 : Date.parse(vnDateTimeToIso(startDate, normalizeTimeInput(startTime) ?? '')),
              end: Date.parse(vnDateTimeToIso(endDate, normalizeTimeInput(endTime) ?? '')),
              roomId: Number(roomId),
            }}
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
          blocked={previewing || !planComplete(previewSessions, actions, 'room', checks)}
          submitLabel={closure ? 'Lưu thay đổi' : 'Lưu lịch khóa phòng'}
          onCancel={close}
        />
      </form>
    </ManagementDialog>
  )
}

/** How long a closure lasts, in the largest whole unit that reads naturally. */
function closureDuration(startsAt: string, endsAt: string) {
  const minutes = Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000)
  if (!Number.isFinite(minutes) || minutes <= 0) return '—'
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const rest = minutes % 60
  return [days && `${days} ngày`, hours && `${hours} giờ`, rest && `${rest} phút`].filter(Boolean).join(' ')
}

/** Everything known about one closure, including the reason the table no longer shows. */
function ClosureSummary({ closure }: { closure: RoomClosureDto }) {
  const typeMeta = getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType)
  const fields: { label: string, value: ReactNode }[] = [
    { label: 'Phòng', value: closure.roomName },
    { label: 'Loại khóa', value: <StatusBadge tone={typeMeta.tone === 'neutral' ? 'muted' : typeMeta.tone}>{typeMeta.label}</StatusBadge> },
    { label: 'Trạng thái', value: <ClosureStatus closure={closure} /> },
    { label: 'Bắt đầu', value: formatDateTimeVn(closure.startsAt) },
    { label: 'Kết thúc', value: formatDateTimeVn(closure.endsAt) },
    { label: 'Thời lượng', value: closureDuration(closure.startsAt, closure.endsAt) },
  ]
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-xl border border-border-default bg-bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map((field) => (
          <div key={field.label} className="min-w-0">
            <dt className="text-xs font-medium text-text-muted">{field.label}</dt>
            <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-text-primary">{field.value}</dd>
          </div>
        ))}
        <div className="min-w-0 border-t border-border-default pt-3 sm:col-span-2 lg:col-span-3">
          <dt className="text-xs font-medium text-text-muted">Lý do</dt>
          <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm text-text-primary">
            {closure.reason?.trim() || <span className="text-text-muted">Không ghi lý do.</span>}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-text-muted">Tạo lúc {formatDateTimeVn(closure.createdAt)}</p>
    </div>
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
  const [editing, setEditing] = useState<{ open: boolean; closure?: RoomClosureDto }>({
    open: false,
  })
  const [resolving, setResolving] = useState<RoomClosureDto | null>(null)
  const [cancelling, setCancelling] = useState<RoomClosureDto | null>(null)
  const write = useCatalogMutation()

  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const roomsQuery = useManagementQuery(loadRooms, { auxiliary: true })
  const rooms = roomsQuery.resource.status === 'ready' ? roomsQuery.resource.data : []

  const list = useCatalogList(fetchClosures, { roomId: '', fromDate: '', toDate: '', status: '', closureType: '', impact: '' }, CLOSURE_LOCAL)
  const data = list.data
  const { fromDate, toDate } = list.query

  const handleSaved = (saved: RoomClosureDto, isEdit: boolean) => {
    setEditing({ open: false })
    write.clearError()
    showToast({
      variant: 'success',
      title: isEdit ? 'Đã cập nhật lịch khóa phòng' : 'Đã tạo lịch khóa phòng',
    })
    list.reload()
    if (saved.pendingAffectedSessionCount > 0) {
      setResolving(saved)
    }
  }

  const handleCancelClosure = (closure: RoomClosureDto) =>
    void write.run(async () => {
      await cancelRoomClosure(closure.id)
      showToast({ variant: 'success', title: 'Đã hủy lịch khóa phòng' })
      list.reload()
    })

  return (
    <>
      <ManagementHeading
        title="Khóa Phòng"
        action={
          <Button data-testid="new-closure" disabled={roomsQuery.resource.status !== 'ready' || !rooms.some(room => room.status === 'ACTIVE')} onClick={() => setEditing({ open: true })}>Tạo lịch khóa phòng</Button>
        }
      />

      <CatalogFilterBar label="Tìm lịch khóa phòng" placeholder="Tìm theo phòng, loại khóa hoặc lý do…"
        searchText={list.searchText} onSearchText={list.setSearchText} onSubmit={list.submitSearch}
        onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort} instant>
        <ToolbarField label="Phòng">
<Select aria-label="Lọc theo phòng tập" value={list.query.roomId}
          onChange={(event) => list.setFilter({ roomId: event.target.value })}>
          <option value="">Tất cả phòng</option>
          {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
        </Select>
</ToolbarField>
<StatusFilter label="Loại khóa" title="Loại khóa" value={list.query.closureType} onChange={(closureType) => list.setFilter({ closureType })}
          options={Object.entries(CLOSURE_TYPE_META).map(([value, meta]) => ({ value, label: meta.label }))} />
<StatusFilter label="Buổi bị ảnh hưởng" title="Buổi bị ảnh hưởng" value={list.query.impact} onChange={(impact) => list.setFilter({ impact })}
          options={[{ value: 'PENDING', label: 'Cần xử lý' }, { value: 'NONE', label: 'Không có buổi trùng' }]} />
<StatusFilter label="Trạng thái lịch khóa" value={list.query.status} onChange={(status) => list.setFilter({ status })}
            options={[{ value: '0', label: 'Đang khóa' }, { value: '1', label: 'Đã lên lịch' }, { value: '2', label: 'Đã kết thúc' }, { value: '3', label: 'Đã hủy' }]} />
        <ToolbarField label="Từ ngày">
<DatePicker aria-label="Từ ngày" className={managementControl} value={fromDate}
          onChange={(event) => list.setFilter({ fromDate: event.target.value })} />
</ToolbarField>
        <ToolbarField label="Đến ngày">
<DatePicker aria-label="Đến ngày" min={fromDate || undefined} className={managementControl} value={toDate}
          onChange={(event) => list.setFilter({ toDate: event.target.value })} />
</ToolbarField>
      </CatalogFilterBar>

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
        label="Danh sách lịch khóa phòng" stickyActions
        headers={columns} columnSorts={list.columnSorts} sort={list.tableSort}
        busy={list.resource.status === 'loading'}
        footer={
          <ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={data?.totalCount}
            onPage={list.setPage} onPageSize={list.setPageSize} />
        }
      >
        {data?.items.length ? (
          data.items.map((closure) => {
            const typeMeta = getEnumMeta(CLOSURE_TYPE_META, closure.closureType, closure.closureType)
            const isActive = closure.status === 'ACTIVE'
            return (
              <tr key={closure.id} className={managementRow}>
                <td className={`${managementCell} whitespace-nowrap font-semibold text-text-primary`}>{closure.roomName}</td>
                <td className={`${managementCell} hidden whitespace-nowrap 2xl:table-cell`}>
                  <StatusBadge tone={typeMeta.tone === 'neutral' ? 'muted' : typeMeta.tone}>{typeMeta.label}</StatusBadge>
                </td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums text-text-primary`}>
                  {formatDateTimeVn(closure.startsAt)}
                </td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums text-text-primary`}>
                  {formatDateTimeVn(closure.endsAt)}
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
                  <TableActionGroup>
                    <TableIconAction
                      label={`Chi tiết lịch khóa ${closure.roomName}`}
                      aria-label={`Chi tiết lịch khóa ${closure.roomName}`}
                      tone={isActive && closure.pendingAffectedSessionCount > 0 ? 'accent' : 'default'}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => setResolving(closure)}
                    />
                    {isActive && (
                      <>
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
                      </>
                    )}
                  </TableActionGroup>
                </td>
              </tr>
            )
          })
        ) : (
          <ManagementTableState
            columns={columns.length}
            resource={list.resource}
            unavailable="Danh sách lịch khóa phòng chưa khả dụng."
            onRetry={list.reload}
            empty={
              list.isFiltered
                ? 'Không có lịch khóa phòng phù hợp với bộ lọc.'
                : 'Chưa có lịch khóa phòng nào.'
            }
            onClear={list.isFiltered ? list.clear : undefined}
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
          title={`Chi tiết lịch khóa · ${resolving.roomName}`}
          summary={<ClosureSummary closure={resolving} />}
          queue={resolving.status === 'ACTIVE'}
          rooms={rooms}
          onClose={() => setResolving(null)}
          onResolved={list.reload}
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
