import { normalizeSearch } from '@/utils/normalizeSearch'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { dateSort, numberSort, textSort } from '@/features/catalog/sorting'
import { ListToolbar } from '@/components/management/ListToolbar'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import type { RoomListItemDto } from '@/features/catalog/types/catalog.types'
import { planComplete } from '@/features/catalog/schemas/closurePlan'
import { useClosureChecks } from '@/features/catalog/hooks/useClosureChecks'
import { ClosurePlan } from '@/features/catalog/components/ClosurePlan'
import type { SessionAction } from '@/features/catalog/types/closure.types'
import { useCallback, useId, useState, type FormEvent } from 'react'
import { Eye, Pencil, Trash2 } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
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
import { TextField } from '@/components/ui/TextField'
import { listAll, listRooms } from '@/features/catalog/api/catalogApi'
import {
  createHolidayClosure,
  deleteHolidayClosure,
  listHolidayClosures,
  previewHolidayClosureConflicts,
  updateHolidayClosure,
} from '@/features/catalog/api/closureApi'
import { AffectedSessionsDialog } from '@/features/catalog/components/AffectedSessionsDialog'
import { CatalogConfirm } from '@/features/catalog/components/CatalogConfirm'
import {
  CatalogField,
  CatalogFormActions,
  CatalogWriteError,
} from '@/features/catalog/components/CatalogControls'
import { useCatalogMutation } from '@/features/catalog/hooks/useCatalogMutation'
import type { AffectedSessionDto, HolidayClosureDto } from '@/features/catalog/types/closure.types'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { addDaysIso, formatDateTimeVn, formatDateVn, todayIsoVn } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

const fold = normalizeSearch
const HOLIDAY_SORTS = [
  dateSort<HolidayClosureDto>('start-asc', 'Từ ngày: gần nhất', (holiday) => holiday.startDate, 'asc'),
  dateSort<HolidayClosureDto>('start-desc', 'Từ ngày: xa nhất', (holiday) => holiday.startDate, 'desc'),
  textSort<HolidayClosureDto>('name-asc', 'Tên A → Z', (holiday) => holiday.name),
  textSort<HolidayClosureDto>('name-desc', 'Tên Z → A', (holiday) => holiday.name, 'desc'),
  numberSort<HolidayClosureDto>('affected-desc', 'Nhiều buổi bị ảnh hưởng nhất', (holiday) => holiday.pendingAffectedSessionCount, 'desc'),
  numberSort<HolidayClosureDto>('affected-asc', 'Ít buổi bị ảnh hưởng nhất', (holiday) => holiday.pendingAffectedSessionCount),
] as const
const HOLIDAY_COLUMN_SORTS = {
  'Tên ngày nghỉ lễ': { asc: 'name-asc', desc: 'name-desc' },
  'Từ ngày': { asc: 'start-asc', desc: 'start-desc' },
  'Buổi bị ảnh hưởng': { asc: 'affected-asc', desc: 'affected-desc', first: 'desc' as const },
}

/** Whole days a holiday covers, both end dates included. */
function holidayDays(holiday: HolidayClosureDto) {
  const span = (Date.parse(holiday.endDate) - Date.parse(holiday.startDate)) / 86_400_000
  return Number.isFinite(span) ? Math.round(span) + 1 : 0
}

function HolidaySummary({ holiday }: { holiday: HolidayClosureDto }) {
  const today = todayIsoVn()
  const timing = holiday.endDate < today
    ? <StatusDot tone="muted" label="Đã qua" />
    : holiday.startDate > today
      ? <StatusDot tone="info" label="Sắp tới" />
      : <StatusDot tone="warning" label="Đang nghỉ" />
  const fields = [
    { label: 'Tên ngày nghỉ lễ', value: holiday.name },
    { label: 'Thời gian', value: timing },
    { label: 'Từ ngày', value: formatDateVn(holiday.startDate) },
    { label: 'Đến ngày', value: formatDateVn(holiday.endDate) },
    { label: 'Số ngày nghỉ', value: `${holidayDays(holiday)} ngày` },
    { label: 'Tạo lúc', value: formatDateTimeVn(holiday.createdAt) },
  ]
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 rounded-xl border border-border-default bg-bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((field) => (
        <div key={field.label} className="min-w-0">
          <dt className="text-xs font-medium text-text-muted">{field.label}</dt>
          <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-text-primary">{field.value}</dd>
        </div>
      ))}
    </dl>
  )
}

const columns = ['Tên ngày nghỉ lễ', 'Từ ngày', 'Đến ngày', 'Buổi bị ảnh hưởng', 'Thao tác']

function currentYearVn(): number {
  return Number(todayIsoVn().slice(0, 4)) || new Date().getFullYear()
}

function HolidayClosureFormDialog({
  rooms,
  holiday,
  onClose,
  onSaved,
}: {
  rooms: readonly RoomListItemDto[]
  holiday?: HolidayClosureDto
  onClose: () => void
  onSaved: (saved: HolidayClosureDto, isEdit: boolean) => void
}) {
  const formId = useId()
  const [name, setName] = useState(holiday?.name ?? '')
  const tomorrow = addDaysIso(todayIsoVn(), 1)
  const [startDate, setStartDate] = useState(holiday?.startDate ?? tomorrow)
  const [endDate, setEndDate] = useState(holiday?.endDate ?? tomorrow)
  const [validationError, setValidationError] = useState('')
  const [actions, setActions] = useState<SessionAction[]>([])
  const [previewSessions, setPreviewSessions] = useState<AffectedSessionDto[] | null>(null)
  const checks = useClosureChecks(previewSessions, actions)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const { pending, error, run } = useCatalogMutation()
  // Every declared holiday, whatever year the list behind the dialog shows. The server rejects an overlap on save only,
  // after the whole plan was filled in, so the range is checked here as soon as it is chosen.
  const loadDeclared = useCallback((signal: AbortSignal) => listHolidayClosures(undefined, signal), [])
  const declared = useManagementQuery(loadDeclared, { auxiliary: true })
  const overlapping = declared.resource.status === 'ready' && startDate && endDate && endDate >= startDate
    ? declared.resource.data.find((other) => other.id !== holiday?.id && other.startDate <= endDate && other.endDate >= startDate)
    : undefined
  const overlapMessage = overlapping
    ? `Khoảng ngày trùng với ngày nghỉ đã có: ${overlapping.name} (${formatDateVn(overlapping.startDate)} – ${formatDateVn(overlapping.endDate)}).`
    : ''

  const close = () => {
    if (!pending && !previewing) onClose()
  }

  const validateDates = (): boolean => {
    if (!startDate || !endDate) {
      setValidationError('Vui lòng chọn ngày bắt đầu và ngày kết thúc.')
      return false
    }
    if (endDate < startDate) {
      setValidationError('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.')
      return false
    }
    if (overlapMessage) {
      setValidationError(overlapMessage)
      return false
    }
    setValidationError('')
    return true
  }

  const handlePreview = async () => {
    if (!validateDates()) return
    setActions([])
    setPreviewSessions(null)
    setPreviewError('')
    setPreviewing(true)
    try {
      const result = await previewHolidayClosureConflicts({ startDate, endDate })
      setPreviewSessions(result.affectedSessions ?? [])
    } catch (err) {
      setPreviewError(
        err instanceof ApiError ? err.message : 'Không thể kiểm tra buổi học bị ảnh hưởng.',
      )
    } finally {
      setPreviewing(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!planComplete(previewSessions, actions, 'holiday', checks)) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      setValidationError('Tên ngày nghỉ lễ không được để trống.')
      return
    }
    if (trimmedName.length > 150) {
      setValidationError('Tên ngày nghỉ lễ không được vượt quá 150 ký tự.')
      return
    }
    if (!validateDates()) return

    void run(async () => {
      if (holiday) {
        const updated = await updateHolidayClosure(holiday.id, {
          sessionActions: actions,
          name: trimmedName,
          startDate,
          endDate,
        })
        onSaved(updated, true)
      } else {
        const created = await createHolidayClosure({
          sessionActions: actions,
          name: trimmedName,
          startDate,
          endDate,
        })
        onSaved(created, false)
      }
    })
  }

  return (
    <ManagementDialog
      size="wide"
      title={holiday ? 'Sửa ngày nghỉ lễ' : 'Thêm ngày nghỉ lễ'}
      onClose={close}
      footer={
        <div className="space-y-2">
          <CatalogWriteError message={error || validationError} />
          <CatalogFormActions form={formId}
            pending={pending}
            blocked={previewing || Boolean(overlapMessage) || !name.trim() || !startDate || !endDate || !planComplete(previewSessions, actions, 'holiday', checks)}
            submitLabel={holiday ? 'Lưu thay đổi' : 'Lưu ngày nghỉ lễ'}
            onCancel={close}
          />
        </div>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          data-testid="holiday-name"
          label="Tên ngày nghỉ lễ"
          required
          maxLength={150}
          value={name}
          disabled={pending || previewing}
          placeholder="Ví dụ: Nghỉ lễ Quốc khánh 2/9"
          onChange={(e) => setName(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CatalogField label="Từ ngày" required>
            {(field) => (
              <DatePicker
                {...field}
                required data-testid="closure-start-date"
                value={startDate}
                disabled={pending || previewing}
                onChange={(e) => {
                  setStartDate(e.target.value)
                  if (endDate && e.target.value > endDate) setEndDate(e.target.value)
                  setPreviewSessions(null)
                }}
              />
            )}
          </CatalogField>

          <CatalogField label="Đến ngày" required>
            {(field) => (
              <DatePicker
                {...field}
                required data-testid="closure-end-date" value={endDate}
                min={startDate || undefined}
                disabled={pending || previewing}
                onChange={(e) => {
                  setEndDate(e.target.value)
                  setPreviewSessions(null)
                }}
              />
            )}
          </CatalogField>
        </div>

        {overlapMessage && (
          <p role="alert" data-testid="holiday-overlap"
            className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-sm text-text-primary">
            {overlapMessage}
          </p>
        )}

        {previewSessions === null ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-divider pt-4">
            <p className="text-sm text-text-secondary">Kiểm tra lịch học trước khi lưu.</p>
            <Button type="button" variant="secondary" disabled={pending || Boolean(overlapMessage)}
              isLoading={previewing} loadingText="Đang kiểm tra…"
              data-testid="preview-closure" onClick={() => void handlePreview()}>
              Xem trước buổi trùng
            </Button>
          </div>
        ) : (
          <ClosurePlan sessions={previewSessions} rooms={rooms} actions={actions} onChange={setActions} checks={checks}
            blocked={{ start: Date.parse(startDate + 'T00:00:00+07:00'), end: Date.parse(endDate + 'T23:59:59+07:00') }} />
        )}
        {previewError && <p role="alert" className="text-sm text-status-danger">{previewError}</p>}
      </form>
    </ManagementDialog>
  )
}

export function HolidayClosuresPage() {
  const { showToast } = useToast()
  const baseYear = currentYearVn()
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined)
  const [searchText, setSearchText] = useState('')
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<string>(HOLIDAY_SORTS[0].key)
  const [editing, setEditing] = useState<{ open: boolean; holiday?: HolidayClosureDto }>({
    open: false,
  })
  const [resolving, setResolving] = useState<HolidayClosureDto | null>(null)
  const [deleting, setDeleting] = useState<HolidayClosureDto | null>(null)
  const write = useCatalogMutation()

  const loadRooms = useCallback((signal: AbortSignal) => listAll(listRooms, signal), [])
  const roomsQuery = useManagementQuery(loadRooms, { auxiliary: true })
  const rooms = roomsQuery.resource.status === 'ready' ? roomsQuery.resource.data : []

  const loadHolidays = useCallback(
    (signal: AbortSignal) => listHolidayClosures(selectedYear, signal),
    [selectedYear],
  )
  const holidaysQuery = useManagementQuery(loadHolidays)
  const allHolidays = holidaysQuery.resource.status === 'ready' ? holidaysQuery.resource.data : undefined
  // The API returns every holiday of the year in one response, so filtering by name here is global, not per page.
  const holidays = allHolidays && [...(search ? allHolidays.filter((h) => fold(h.name).includes(fold(search))) : allHolidays)]
    .sort((HOLIDAY_SORTS.find((item) => item.key === sortKey) ?? HOLIDAY_SORTS[0]).compare)

  const handleSaved = (saved: HolidayClosureDto, isEdit: boolean) => {
    setEditing({ open: false })
    write.clearError()
    showToast({
      variant: 'success',
      title: isEdit ? 'Đã cập nhật ngày nghỉ lễ' : 'Đã thêm ngày nghỉ lễ',
    })
    const savedYear = Number(saved.startDate.slice(0, 4))
    if (selectedYear && savedYear && savedYear !== selectedYear) {
      setSelectedYear(savedYear)
    } else {
      holidaysQuery.retry()
    }
    if (saved.pendingAffectedSessionCount > 0) {
      setResolving(saved)
    }
  }

  const handleDelete = (holiday: HolidayClosureDto) =>
    void write.run(async () => {
      await deleteHolidayClosure(holiday.id)
      showToast({ variant: 'success', title: 'Đã xóa ngày nghỉ lễ' })
      holidaysQuery.retry()
    })

  const yearOptions = [baseYear - 1, baseYear, baseYear + 1, baseYear + 2]

  return (
    <>
      <ManagementHeading
        title="Ngày Nghỉ Lễ"
        action={
          <Button data-testid="new-closure" onClick={() => setEditing({ open: true })}>Thêm ngày nghỉ lễ</Button>
        }
      />

      <ListToolbar
          label="Tìm ngày nghỉ lễ"
          placeholder="Tìm theo tên ngày nghỉ lễ"
          searchText={searchText}
          onSearchText={(value) => { setSearchText(value); setSearch(value.trim()) }}
          onSubmit={(event) => event.preventDefault()}
          onClear={() => { setSearchText(''); setSearch(''); setSelectedYear(undefined); setSortKey(HOLIDAY_SORTS[0].key) }}
          sort={{ value: sortKey, options: HOLIDAY_SORTS, onChange: setSortKey, inHeaders: true }}
          isFiltered={Boolean(search || selectedYear) || sortKey !== HOLIDAY_SORTS[0].key}
          resultCount={holidays?.length}
          instant
        >
          <ToolbarField label="Năm">
<Select
            aria-label="Lọc theo năm"
            className={managementControl}
            value={selectedYear ?? ''}
            onChange={(e) =>
              setSelectedYear(e.target.value ? Number(e.target.value) : undefined)
            }
          >
            <option value="">Tất cả các năm</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </Select>
</ToolbarField>
        </ListToolbar>

      <CatalogWriteError message={write.error} />

      <PaginatedRows key={`${selectedYear}|${search}|${sortKey}`} rows={holidays ?? []}>
        {(pageRows, footer) => (
          <ManagementTable
            label="Danh sách ngày nghỉ lễ"
            headers={columns}
            columnSorts={HOLIDAY_COLUMN_SORTS}
            sort={{ value: sortKey, defaultKey: HOLIDAY_SORTS[0].key, onChange: setSortKey }}
            footer={footer}
            busy={holidaysQuery.resource.status === 'loading'}
          >
            {holidays && holidays.length > 0 ? (
              pageRows.map((holiday) => (
                <tr key={holiday.id} className={managementRow}>
                  <td className={`${managementCell} whitespace-nowrap`}>
                    <span className="font-semibold text-text-primary">{holiday.name}</span>
                  </td>
                  <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(holiday.startDate)}</td>
                  <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(holiday.endDate)}</td>
                  <td className={`${managementCell} whitespace-nowrap`}>
                    {holiday.pendingAffectedSessionCount > 0 ? (
                      <StatusDot
                        tone="warning"
                        textClassName="whitespace-nowrap"
                        label={`Cần xử lý ${holiday.pendingAffectedSessionCount} buổi`}
                      />
                    ) : (
                      <StatusDot tone="success" textClassName="whitespace-nowrap" label="Không có buổi trùng" />
                    )}
                  </td>
                  <td className={`${managementCell} whitespace-nowrap text-right`}>
                    <TableActionGroup>
                      <TableIconAction
                        label={`Chi tiết ngày lễ ${holiday.name}`}
                        aria-label={`Chi tiết ngày lễ ${holiday.name}`}
                        tone={holiday.pendingAffectedSessionCount > 0 ? 'accent' : 'default'}
                        icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setResolving(holiday)}
                      />
                      <TableIconAction
                        label={`Sửa ngày lễ ${holiday.name}`}
                        aria-label={`Sửa ngày lễ ${holiday.name}`}
                        icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                        data-testid={`edit-closure-${holiday.id}`} onClick={() => setEditing({ open: true, holiday })}
                      />
                      <TableIconAction
                        label={`Xóa ngày lễ ${holiday.name}`}
                        aria-label={`Xóa ngày lễ ${holiday.name}`}
                        tone="danger"
                        disabled={write.pending}
                        icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                        data-testid={`remove-closure-${holiday.id}`} onClick={() => setDeleting(holiday)}
                      />
                    </TableActionGroup>
                  </td>
                </tr>
              ))
            ) : (
              <ManagementTableState
                columns={columns.length}
                resource={holidaysQuery.resource}
                unavailable="Danh sách ngày nghỉ lễ chưa khả dụng."
                onRetry={holidaysQuery.retry}
                empty={
                  search
                    ? `Không có ngày nghỉ lễ nào khớp “${search}”.`
                    : selectedYear
                      ? `Chưa có ngày nghỉ lễ nào trong năm ${selectedYear}.`
                      : 'Chưa có ngày nghỉ lễ nào.'
                }
                onClear={selectedYear || search ? () => { setSearchText(''); setSearch(''); setSelectedYear(undefined) } : undefined}
              />
            )}
          </ManagementTable>
        )}
      </PaginatedRows>

      {editing.open && (
        <HolidayClosureFormDialog rooms={rooms}
          holiday={editing.holiday}
          onClose={() => setEditing({ open: false })}
          onSaved={handleSaved}
        />
      )}

      {resolving && (
        <AffectedSessionsDialog
          kind="holiday"
          closureId={resolving.id}
          title={`Chi tiết ngày nghỉ lễ · ${resolving.name}`}
          summary={<HolidaySummary holiday={resolving} />}
          rooms={rooms}
          onClose={() => setResolving(null)}
          onResolved={holidaysQuery.retry}
        />
      )}

      {deleting && (
        <CatalogConfirm
          eyebrow="XÁC NHẬN XÓA NGÀY NGHỈ LỄ"
          title={`Xóa ngày nghỉ lễ "${deleting.name}"?`}
          description={`Khoảng ngày ${formatDateVn(deleting.startDate)} – ${formatDateVn(deleting.endDate)} sẽ không còn bị chặn làm ngày nghỉ lễ. Các buổi học đã dời hoặc đã hủy trước đó sẽ giữ nguyên.`}
          confirmLabel="Xóa ngày nghỉ lễ"
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            handleDelete(deleting)
            setDeleting(null)
          }}
        />
      )}
    </>
  )
}
