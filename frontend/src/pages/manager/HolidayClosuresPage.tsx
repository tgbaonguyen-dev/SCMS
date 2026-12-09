import { useCallback, useState, type FormEvent } from 'react'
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
import { formatDateVn, formatTimeVn, todayIsoVn } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

const columns = ['Tên ngày nghỉ lễ', 'Khoảng ngày', 'Buổi bị ảnh hưởng', 'Thao tác']

function currentYearVn(): number {
  return Number(todayIsoVn().slice(0, 4)) || new Date().getFullYear()
}

function HolidayClosureFormDialog({
  holiday,
  onClose,
  onSaved,
}: {
  holiday?: HolidayClosureDto
  onClose: () => void
  onSaved: (saved: HolidayClosureDto, isEdit: boolean) => void
}) {
  const [name, setName] = useState(holiday?.name ?? '')
  const [startDate, setStartDate] = useState(holiday?.startDate ?? todayIsoVn())
  const [endDate, setEndDate] = useState(holiday?.endDate ?? todayIsoVn())
  const [validationError, setValidationError] = useState('')
  const [previewSessions, setPreviewSessions] = useState<AffectedSessionDto[] | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const { pending, error, run } = useCatalogMutation()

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
    setValidationError('')
    return true
  }

  const handlePreview = async () => {
    if (!validateDates()) return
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
          name: trimmedName,
          startDate,
          endDate,
        })
        onSaved(updated, true)
      } else {
        const created = await createHolidayClosure({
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
      title={holiday ? 'Sửa ngày nghỉ lễ' : 'Thêm ngày nghỉ lễ'}
      onClose={close}
    >
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <CatalogWriteError message={error || validationError} />

        <TextField
          label="Tên ngày nghỉ lễ"
          required
          maxLength={150}
          value={name}
          disabled={pending}
          placeholder="Ví dụ: Nghỉ lễ Quốc khánh 2/9"
          onChange={(e) => setName(e.target.value)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <CatalogField label="Từ ngày" required>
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

          <CatalogField label="Đến ngày" required>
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
        </div>

        {/* Step 1: Preview conflicting sessions */}
        <div className="flex flex-col gap-2 rounded-[8px] border border-white/[0.08] bg-white/[0.03] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-primary">
              Bước 1 · Kiểm tra buổi học trùng ngày lễ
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
                Không có buổi học nào trùng trong khoảng ngày nghỉ lễ này.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-status-warning">
                  Phát hiện {previewSessions.length} buổi học bị ảnh hưởng. Sau khi lưu, bạn có thể
                  dời từng buổi xuống cuối khóa, dời sang ngày khác hoặc hủy buổi.
                </p>
                <ul className="max-h-36 space-y-1 overflow-y-auto text-xs text-text-secondary">
                  {previewSessions.map((s) => (
                    <li key={s.sessionId}>
                      • {s.className} (Buổi #{s.seqNo}) — {formatDateVn(s.startsAt)}{' '}
                      {formatTimeVn(s.startsAt)}–{formatTimeVn(s.endsAt)} ({s.roomName})
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>

        <CatalogFormActions
          pending={pending}
          blocked={previewing}
          submitLabel={holiday ? 'Lưu thay đổi' : 'Lưu ngày nghỉ lễ'}
          onCancel={close}
        />
      </form>
    </ManagementDialog>
  )
}

export function HolidayClosuresPage() {
  const { showToast } = useToast()
  const baseYear = currentYearVn()
  const [selectedYear, setSelectedYear] = useState<number | undefined>(baseYear)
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
  const holidays = holidaysQuery.resource.status === 'ready' ? holidaysQuery.resource.data : undefined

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
          <Button onClick={() => setEditing({ open: true })}>Thêm ngày nghỉ lễ</Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
        <label className="flex flex-col gap-1 text-xs text-text-secondary">
          <span>Năm áp dụng</span>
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
        </label>
      </div>

      <CatalogWriteError message={write.error} />

      <ManagementTable
        label="Danh sách ngày nghỉ lễ"
        headers={columns}
        busy={holidaysQuery.resource.status === 'loading'}
      >
        {holidays && holidays.length > 0 ? (
          holidays.map((holiday) => (
            <tr key={holiday.id} className={managementRow}>
              <td className={`${managementCell} whitespace-nowrap`}>
                <span className="font-semibold text-text-primary">{holiday.name}</span>
              </td>
              <td className={`${managementCell} whitespace-nowrap tabular-nums`}>
                {holiday.startDate === holiday.endDate
                  ? formatDateVn(holiday.startDate)
                  : `${formatDateVn(holiday.startDate)} – ${formatDateVn(holiday.endDate)}`}
              </td>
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
                    label={
                      holiday.pendingAffectedSessionCount > 0
                        ? `Xử lý buổi (${holiday.pendingAffectedSessionCount})`
                        : 'Buổi ảnh hưởng'
                    }
                    aria-label={
                      holiday.pendingAffectedSessionCount > 0
                        ? `Xử lý buổi (${holiday.pendingAffectedSessionCount})`
                        : 'Buổi ảnh hưởng'
                    }
                    tone={holiday.pendingAffectedSessionCount > 0 ? 'accent' : 'default'}
                    icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setResolving(holiday)}
                  />
                  <TableIconAction
                    label={`Sửa ngày lễ ${holiday.name}`}
                    aria-label={`Sửa ngày lễ ${holiday.name}`}
                    icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setEditing({ open: true, holiday })}
                  />
                  <TableIconAction
                    label={`Xóa ngày lễ ${holiday.name}`}
                    aria-label={`Xóa ngày lễ ${holiday.name}`}
                    tone="danger"
                    disabled={write.pending}
                    icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setDeleting(holiday)}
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
              selectedYear
                ? `Chưa có ngày nghỉ lễ nào trong năm ${selectedYear}.`
                : 'Chưa có ngày nghỉ lễ nào.'
            }
            onClear={selectedYear ? () => setSelectedYear(undefined) : undefined}
          />
        )}
      </ManagementTable>

      {editing.open && (
        <HolidayClosureFormDialog
          holiday={editing.holiday}
          onClose={() => setEditing({ open: false })}
          onSaved={handleSaved}
        />
      )}

      {resolving && (
        <AffectedSessionsDialog
          kind="holiday"
          closureId={resolving.id}
          title={`Xử lý buổi bị ảnh hưởng · ${resolving.name}`}
          subtitle={`Khoảng nghỉ lễ: ${formatDateVn(resolving.startDate)} – ${formatDateVn(resolving.endDate)}. Dời xuống cuối khóa, dời sang ngày khác hoặc hủy từng buổi trùng lịch.`}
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
