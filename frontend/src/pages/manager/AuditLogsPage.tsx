import { PaginatedRows } from '@/components/management/PaginatedRows'
import { DEFAULT_PAGE_SIZE, lastPage } from '@/features/management/managementQuery'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye } from 'lucide-react'
import { ListToolbar } from '@/components/management/ListToolbar'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { managementControl } from '@/components/management/managementPresentation'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { ManagementPagination, ManagementTable, ManagementTableState, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { StatusDot } from '@/components/domain/StatusDot'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { TimeField } from '@/components/ui/TimeField'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { getAuditLogsApi } from '@/features/reporting/api/managerApi'
import type { AuditLogItemDto } from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { formatDateTimeVn, normalizeTimeInput } from '@/utils/date'
import { getEnumMeta, ROLE_CODE_META } from '@/utils/enumLabels'
import { getSystemSettingLabel } from '@/utils/systemSettingLabels'
import { Select } from '@/components/ui/Select'

export interface AuditLogsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const ACTION_OPTIONS = [
  { value: '', label: 'Tất cả hành động' },
  { value: 'SYSTEM_SETTING_UPDATED', label: 'Cập nhật cấu hình hệ thống' },
  { value: 'UPDATE_ROLE_PERMISSIONS', label: 'Đổi quyền của vai trò' },
  { value: 'PAYMENT_CASH', label: 'Thu tiền mặt tại quầy' },
  { value: 'PAYMENT_QR_RECEIVED', label: 'Nhận thanh toán VietQR' },
  { value: 'PAYMENT_RESOLVE', label: 'Xử lý đơn thanh toán' },
  { value: 'PAYMENT_TRANSFER_PENDING', label: 'Chờ chuyển thanh toán' },
  { value: 'REFUND_RECORD', label: 'Ghi nhận hoàn tiền' },
  { value: 'INVOICE_VOID', label: 'Hủy biên nhận' },
  { value: 'INVOICE_ADJUSTMENT', label: 'Điều chỉnh biên nhận' },
  { value: 'ENROLLMENT_CREATED_ON_BEHALF', label: 'Đăng ký lớp hộ' },
  { value: 'ENROLLMENT_CANCELLED_ON_BEHALF', label: 'Hủy đăng ký hộ' },
  { value: 'CANCELLED_CLASS_DECISION_BY_MANAGER', label: 'Xử lý lớp bị hủy' },
  { value: 'MEMBERSHIP_DAYS_ADJUSTED', label: 'Điều chỉnh ngày gói' },
  { value: 'SESSION_RESCHEDULED', label: 'Đổi lịch buổi học' },
  { value: 'SESSION_ADDED', label: 'Thêm buổi học' },
  { value: 'SESSION_CANCELLED', label: 'Hủy buổi học' },
  { value: 'SESSION_PUSHED_TO_END', label: 'Dời buổi học xuống cuối lịch' },
  { value: 'SESSION_SUBSTITUTE_COACH', label: 'Gán huấn luyện viên dạy thay' },
  // Written by the backend since PR #122: CLASS_LOW_ENROLLMENT_DISMISSED (manager dismisses the low-enrollment warning) and
  // CANCELLED_CLASS_CHOICE_ON_BEHALF (staff choose the cancelled-class option for a member). The filter is an exact match.
  { value: 'CLASS_LOW_ENROLLMENT_DISMISSED', label: 'Bỏ qua cảnh báo lớp thiếu sĩ số' },
  { value: 'CANCELLED_CLASS_CHOICE_ON_BEHALF', label: 'Chọn phương án lớp bị hủy hộ học viên' },
  { value: 'ATTENDANCE_OVERRIDE', label: 'Sửa điểm danh sau hạn chốt' },
  { value: 'SESSION_RESULT_OVERRIDE', label: 'Sửa kết quả sau hạn chốt' },
  { value: 'LOGIN_TEMP_LOCKED', label: 'Tạm khóa đăng nhập' },
  { value: 'MEMBER_EMAIL_CHANGED', label: 'Đổi email học viên' },
  { value: 'MEMBER_REGISTER_ON_BEHALF', label: 'Đăng ký học viên tại quầy' },
  { value: 'STAFF_PASSWORD_RESET', label: 'Đặt lại mật khẩu nhân sự' },
  { value: 'CLASS_COACH_CHANGED', label: 'Đổi huấn luyện viên của lớp' },
  { value: 'CLASS_OPENED', label: 'Mở đăng ký lớp' },
  { value: 'COURSE_DISCONTINUED', label: 'Ngừng khóa học' },
  { value: 'COURSE_REOPENED', label: 'Mở lại khóa học' },
  { value: 'ROOM_EQUIPMENT_SYNCED', label: 'Cập nhật thiết bị trong phòng' },
  { value: 'CLASS_CREATED', label: 'Thêm lớp' },
  { value: 'CLASS_UPDATED', label: 'Cập nhật lớp' },
  { value: 'CLASS_CANCELLED', label: 'Hủy lớp' },
  { value: 'CLASS_DELETED', label: 'Xóa lớp' },
  { value: 'COURSE_CREATED', label: 'Thêm khóa học' },
  { value: 'COURSE_UPDATED', label: 'Cập nhật khóa học' },
  { value: 'COURSE_DELETED', label: 'Xóa khóa học' },
  { value: 'EQUIPMENT_CREATED', label: 'Thêm thiết bị' },
  { value: 'EQUIPMENT_UPDATED', label: 'Cập nhật thiết bị' },
  { value: 'EQUIPMENT_DELETED', label: 'Xóa thiết bị' },
  { value: 'SPORT_CREATED', label: 'Thêm môn học' },
  { value: 'SPORT_UPDATED', label: 'Cập nhật môn học' },
  { value: 'SPORT_DELETED', label: 'Xóa môn học' },
  { value: 'ROOM_TYPE_CREATED', label: 'Thêm loại phòng' },
  { value: 'ROOM_TYPE_UPDATED', label: 'Đổi tên loại phòng' },
  { value: 'ROOM_TYPE_DELETED', label: 'Xóa loại phòng' },
  { value: 'EQUIPMENT_UNIT_CREATED', label: 'Thêm đơn vị tính' },
  { value: 'EQUIPMENT_UNIT_UPDATED', label: 'Đổi tên đơn vị tính' },
  { value: 'EQUIPMENT_UNIT_DELETED', label: 'Xóa đơn vị tính' },
  { value: 'ROOM_CREATED', label: 'Thêm phòng' },
  { value: 'ROOM_UPDATED', label: 'Cập nhật phòng' },
  { value: 'ROOM_CLOSURE_CREATED', label: 'Thêm lịch khóa phòng' },
  { value: 'ROOM_CLOSURE_UPDATED', label: 'Cập nhật lịch khóa phòng' },
  { value: 'ROOM_CLOSURE_CANCELLED', label: 'Hủy lịch khóa phòng' },
  { value: 'HOLIDAY_CLOSURE_CREATED', label: 'Thêm lịch nghỉ' },
  { value: 'HOLIDAY_CLOSURE_UPDATED', label: 'Cập nhật lịch nghỉ' },
  { value: 'HOLIDAY_CLOSURE_DELETED', label: 'Xóa lịch nghỉ' },
  { value: 'MEMBERSHIP_PLAN_CREATED', label: 'Thêm gói thành viên' },
  { value: 'MEMBERSHIP_PLAN_UPDATED', label: 'Cập nhật gói thành viên' },
  { value: 'MEMBERSHIP_PLAN_DELETED', label: 'Xóa gói thành viên' },
  { value: 'STAFF_CREATED', label: 'Thêm tài khoản nhân sự' },
  { value: 'STAFF_UPDATED', label: 'Cập nhật tài khoản nhân sự' },
  { value: 'STAFF_LOCKED', label: 'Khóa tài khoản nhân sự' },
  { value: 'STAFF_UNLOCKED', label: 'Mở khóa tài khoản nhân sự' },
  { value: 'MEMBER_UPDATED', label: 'Cập nhật tài khoản học viên' },
  { value: 'MEMBER_LOCKED', label: 'Khóa tài khoản học viên' },
  { value: 'MEMBER_UNLOCKED', label: 'Mở khóa tài khoản học viên' },
]

const ENTITY_OPTIONS = [
  { value: '', label: 'Tất cả đối tượng' },
  { value: 'SystemSetting', label: 'Cấu hình hệ thống' },
  { value: 'ORDER', label: 'Đơn hàng' },
  { value: 'PAYMENT', label: 'Giao dịch thanh toán' },
  { value: 'SESSION', label: 'Buổi học' },
  { value: 'User', label: 'Tài khoản' },
  { value: 'Member', label: 'Học viên' },
  { value: 'CLASS', label: 'Lớp học' },
  { value: 'role_permissions', label: 'Quyền của vai trò' },
  { value: 'INVOICE', label: 'Biên nhận' },
  { value: 'ENROLLMENT', label: 'Đăng ký lớp' },
  { value: 'MEMBERSHIP', label: 'Gói đã mua' },
  { value: 'MEMBERSHIP_PLAN', label: 'Gói thành viên' },
  { value: 'ROOM_TYPE', label: 'Loại phòng' },
  { value: 'EQUIPMENT_UNIT', label: 'Đơn vị tính' },
  { value: 'ROOM', label: 'Phòng' },
  { value: 'ROOM_CLOSURE', label: 'Lịch khóa phòng' },
  { value: 'HOLIDAY_CLOSURE', label: 'Lịch nghỉ' },
  { value: 'SPORT', label: 'Môn học' },
  { value: 'COURSE', label: 'Khóa học' },
  { value: 'EQUIPMENT', label: 'Thiết bị' },
]

const ACTION_LABEL_MAP: Record<string, string> = Object.fromEntries(
  ACTION_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
)

const ENTITY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  ENTITY_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
)

const ACTION_GROUP_LABEL_MAP: Record<string, string> = {
  IDENTITY: 'Tài khoản',
  SETTINGS: 'Phân quyền và cấu hình',
  SCHEDULING: 'Danh mục, lớp và lịch',
  PAYMENTS: 'Thanh toán',
  TRAINING: 'Đào tạo',
}

function formatAuditActionVn(action: string): string {
  const key = action.trim().toUpperCase()
  return ACTION_LABEL_MAP[key] ?? action
}

function formatAuditEntityVn(entityType: string): string {
  return ENTITY_LABEL_MAP[entityType.trim()] ?? entityType
}

function formatAuditGroupVn(group?: string | null): string {
  if (!group) return ''
  return ACTION_GROUP_LABEL_MAP[group.trim().toUpperCase()] ?? group
}

function formatActorRoleVn(role?: string | null): string {
  return getEnumMeta(ROLE_CODE_META, role, role || '—').label
}

function formatDiffValue(val: unknown): string {
  if (val === undefined || val === null) return '(trống)'
  if (typeof val === 'string') return val
  return JSON.stringify(val)
}

interface OpeningHourEntryLike {
  day: number
  open?: string
  close?: string
  closed?: boolean
}

const WEEKDAY_VN_MAP: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
}


function tryParseOpeningHours(value: unknown): OpeningHourEntryLike[] | null {
  let parsed: unknown = value
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed.startsWith('[')) return null
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      return null
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null
  const valid = parsed.every(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as OpeningHourEntryLike).day === 'number',
  )
  return valid ? (parsed as OpeningHourEntryLike[]) : null
}

function formatOpeningHourSlot(entry?: OpeningHourEntryLike): string {
  if (!entry) return '—'
  if (entry.closed) return 'Đóng cửa'
  return `${entry.open ?? '—'} – ${entry.close ?? '—'}`
}

function formatReadableValue(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Bật' : 'Tắt'
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        return JSON.stringify(JSON.parse(trimmed), null, 2)
      } catch {
        return value
      }
    }
    return value
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2)
  }
  return formatDiffValue(value)
}

export function AuditLogsPage({ onNavigate, onLoggedOut }: AuditLogsPageProps) {
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [fromTime, setFromTime] = useState('00:00')
  const [toTime, setToTime] = useState('00:00')
  const [actorId, setActorId] = useState('')
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [entityId, setEntityId] = useState('')
  const [actionGroup, setActionGroup] = useState('')
  const [sort, setSort] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [revision, setRevision] = useState(0)

  const [items, setItems] = useState<AuditLogItemDto[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [selectedLog, setSelectedLog] = useState<AuditLogItemDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadLogs = useCallback(
    async (signal?: AbortSignal) => {
      const startTime = normalizeTimeInput(fromTime)
      const endTime = normalizeTimeInput(toTime)
      const from = fromDate && startTime ? `${fromDate}T${startTime}` : undefined
      const to = toDate && endTime ? `${toDate}T${endTime}` : undefined
      if ((fromDate && !from) || (toDate && !to) || (from && to && from > to)) {
        setErrorMsg(!from && fromDate || !to && toDate ? 'Nhập giờ hợp lệ từ 00:00 đến 23:59.'
          : 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
        setIsLoading(false)
        return
      }
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getAuditLogsApi(
          {
            fromDate: from,
            toDate: to,
            actorId: actorId.trim() || undefined,
            action: action || undefined,
            entityType: entityType || undefined,
            entityId: entityId.trim() || undefined,
            page,
            pageSize,
            actionGroup: actionGroup || undefined,
            sort,
          },
          signal,
        )
        if (!signal?.aborted) {
          if (page > lastPage(res.totalCount, pageSize)) setPage(lastPage(res.totalCount, pageSize))
          setItems(res.items)
          setTotalCount(res.totalCount)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải nhật ký thao tác.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [fromDate, toDate, fromTime, toTime, actorId, action, entityType, entityId, page, pageSize, actionGroup, sort],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadLogs(controller.signal)
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadLogs, revision])

  const diffKeys = useMemo(() => {
    if (!selectedLog) return []
    const keys = new Set<string>([
      ...Object.keys(selectedLog.oldValues ?? {}),
      ...Object.keys(selectedLog.newValues ?? {}),
    ])
    return Array.from(keys)
  }, [selectedLog])

  const headers = ['Thời gian', 'Người thực hiện', 'Hành động', 'Đối tượng', { label: 'Chi tiết', align: 'right' }] as const

  const isFiltered = Boolean(fromDate || toDate || actorId || action || entityType || entityId || actionGroup) || sort !== 'desc'

  const handleResetFilters = () => {
    setFromDate('')
    setToDate('')
    setFromTime('00:00')
    setToTime('00:00')
    setActorId('')
    setAction('')
    setEntityType('')
    setEntityId('')
    setActionGroup('')
    setSort('desc')
    setPage(1)
  }

  return (
    <ManagerPortalLayout
      activeNav="audit-logs"
      title="Nhật Ký Thao Tác"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        <ListToolbar
          label="Tìm người thực hiện" instant
          placeholder="Tên, email, SĐT hoặc ID người thực hiện"
          searchText={actorId} onSearchText={(value) => { setActorId(value); setPage(1) }}
          onSubmit={() => undefined} onClear={handleResetFilters}
          isFiltered={isFiltered} resultCount={isLoading || errorMsg ? undefined : totalCount}
          sort={{ value: sort, label: 'Sắp xếp theo thời điểm', options: [
            { key: 'desc', label: 'Mới nhất trước' }, { key: 'asc', label: 'Cũ nhất trước' },
          ], onChange: (key) => { setSort(key === 'asc' ? 'asc' : 'desc'); setPage(1) }, inHeaders: true }}
        >
          {[
            { label: 'Từ thời điểm', date: fromDate, time: fromTime, setDate: setFromDate, setTime: setFromTime },
            { label: 'Đến thời điểm', date: toDate, time: toTime, setDate: setToDate, setTime: setToTime },
          ].map((boundary) => (
            <ToolbarField key={boundary.label} label={boundary.label}>
              <div className="grid grid-cols-[minmax(0,10rem)_6rem] gap-2">
                <DatePicker aria-label={`${boundary.label} - ngày`} className={managementControl} value={boundary.date}
                  onValueChange={(value) => {
                    boundary.setDate(value)
                    if (!value) boundary.setTime('00:00')
                    setPage(1)
                  }} />
                <TimeField aria-label={`${boundary.label} - giờ`} className={managementControl} value={boundary.time} disabled={!boundary.date}
                  required={Boolean(boundary.date)} onValueChange={(value) => {
                    boundary.setTime(value)
                    setPage(1)
                  }} />
              </div>
            </ToolbarField>
          ))}
          <ToolbarField label="Loại hành động">
            <Select aria-label="Loại hành động" value={action} className={managementControl}
              onChange={(e) => { setAction(e.target.value); setPage(1) }}>
              {ACTION_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </Select>
          </ToolbarField>
          <ToolbarField label="Đối tượng">
            <Select aria-label="Đối tượng" value={entityType} className={managementControl}
              onChange={(e) => { setEntityType(e.target.value); setPage(1) }}>
              {ENTITY_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </Select>
          </ToolbarField>
          <ToolbarField label="Mã đối tượng" className="grow-[3] basis-[16rem]">
            <input type="text" aria-label="Mã đối tượng" placeholder="VD: DH00000845…" value={entityId}
              onChange={(e) => { setEntityId(e.target.value); setPage(1) }} className={`${managementControl} w-full`} />
          </ToolbarField>
          <ToolbarField label="Nhóm thao tác">
            <Select aria-label="Nhóm thao tác" value={actionGroup} className={managementControl}
              onChange={(e) => { setActionGroup(e.target.value); setPage(1) }}>
              <option value="">Tất cả nhóm</option>
              {Object.entries(ACTION_GROUP_LABEL_MAP).map(([value, label]) =>
                <option key={value} value={value}>{label}</option>)}
            </Select>
          </ToolbarField>
        </ListToolbar>

        <ManagementTable label="Nhật ký thao tác" headers={headers} busy={isLoading}
          columnSorts={{ 'Thời gian': { asc: 'asc', desc: 'desc', first: 'desc' } }}
          sort={{ value: sort, defaultKey: 'desc', onChange: (key) => { setSort(key === 'asc' ? 'asc' : 'desc'); setPage(1) } }}
          footer={!isLoading && !errorMsg && <ManagementPagination page={page} pageSize={pageSize}
            totalCount={totalCount} onPage={setPage} onPageSize={(size) => {
              setPageSize(size)
              setPage(1)
            }} />}>
          {!isLoading && !errorMsg && items.length ? items.map((log) => (
            <tr
              key={log.id}
              className="border-t border-border-divider transition-colors hover:bg-white/[0.03]"
            >
              <td className="whitespace-nowrap px-4 py-3 font-sans tabular-nums text-text-secondary">
                {formatDateTimeVn(log.occurredAt)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">{log.actorName}</td>
              <td className="whitespace-nowrap px-4 py-3 text-text-primary">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>{formatAuditActionVn(log.action)}</span>
                  {log.isEmergency && <StatusDot tone="danger" label="Khẩn cấp" />}
                </div>
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">{formatAuditEntityVn(log.entityType)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right">
                <TableActionGroup>
                  <TableIconAction
                    label="Xem chi tiết"
                    aria-label="Xem chi tiết"
                    icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setSelectedLog(log)}
                  />
                </TableActionGroup>
              </td>
            </tr>
          )) : <ManagementTableState columns={headers.length}
            resource={isLoading ? { status: 'loading' } : errorMsg ? { status: 'error', message: errorMsg } : { status: 'ready', data: items }}
            empty="Không tìm thấy bản ghi nhật ký phù hợp với bộ lọc hiện tại."
            unavailable="Nhật ký thao tác chưa khả dụng."
            onRetry={() => setRevision((value) => value + 1)} />}
        </ManagementTable>

        {/* Diff Detail Modal */}
        {selectedLog && (
          <ManagementDialog
            title="Chi tiết thay đổi"
            size="wide"
            onClose={() => setSelectedLog(null)}
          >
            <div className="flex flex-col gap-[16px]">
              <p className="font-sans text-[12px] font-semibold text-brand-orange">
                #{selectedLog.id} · {formatAuditActionVn(selectedLog.action)}
              </p>

              <div className="grid grid-cols-1 gap-[10px] rounded-[8px] border border-white/[0.08] bg-[#111116] p-[14px] font-sans text-[13px] sm:grid-cols-2">
                <div>
                  <span className="text-text-muted">Thời gian: </span>
                  <strong className="tabular-nums text-text-primary">
                    {formatDateTimeVn(selectedLog.occurredAt)}
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted">Người thực hiện: </span>
                  <strong className="text-text-primary">
                    {selectedLog.actorName} ({formatActorRoleVn(selectedLog.actorRole)})
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted">Nhóm hành động: </span>
                  <strong className="text-text-primary">{formatAuditGroupVn(selectedLog.actionGroup)}</strong>
                </div>
                <div>
                  <span className="text-text-muted">Đối tượng: </span>
                  <strong className="tabular-nums text-text-primary">
                    {formatAuditEntityVn(selectedLog.entityType)} · {selectedLog.entityCode ?? selectedLog.entityId}
                  </strong>
                </div>
                {selectedLog.isEmergency && (
                  <div>
                    <span className="rounded-full bg-rose-500/20 px-[8px] py-[2px] text-xs font-semibold text-rose-400">
                      Thao tác khẩn cấp (vượt ngưỡng giờ quy định)
                    </span>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <span className="text-text-muted">Tóm tắt: </span>
                  <span className="text-text-primary">{selectedLog.summary.replace(selectedLog.action, formatAuditActionVn(selectedLog.action))}</span>
                </div>
                {selectedLog.reason && (
                  <div className="sm:col-span-2">
                    <span className="text-text-muted">Lý do: </span>
                    <span className="text-amber-300">{selectedLog.reason}</span>
                  </div>
                )}
              </div>

              {/* Field-by-field diff */}
              <div>
                <h3 className="mb-[10px] font-sans text-[13px] font-semibold text-text-secondary">
                  Nội dung thay đổi
                </h3>
                {diffKeys.length === 0 ? (
                  <p className="rounded-[8px] border border-white/[0.08] bg-[#161822] p-[14px] font-sans text-[13px] text-text-muted">
                    Bản ghi này không có dữ liệu so sánh trước và sau.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {diffKeys.map((key) => {
                      const oldVal = selectedLog.oldValues?.[key]
                      const newVal = selectedLog.newValues?.[key]
                      const oldHours = tryParseOpeningHours(oldVal)
                      const newHours = tryParseOpeningHours(newVal)
                      const fieldLabel = getSystemSettingLabel(key)

                      if (oldHours || newHours) {
                        const days = [1, 2, 3, 4, 5, 6, 7]
                        const oldMap = new Map((oldHours ?? []).map((h) => [h.day, h]))
                        const newMap = new Map((newHours ?? []).map((h) => [h.day, h]))
                        const changedDays = days.filter(
                          (d) =>
                            formatOpeningHourSlot(oldMap.get(d)) !==
                            formatOpeningHourSlot(newMap.get(d)),
                        )
                        const rowsToShow = changedDays.length > 0 ? changedDays : days

                        return (
                          <div
                            key={key}
                            className="overflow-hidden rounded-[8px] border border-white/[0.09] bg-[#161822]"
                          >
                            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
                              <span className="font-sans text-[13px] font-semibold text-text-primary">
                                {fieldLabel}
                              </span>
                              <span className="font-sans text-xs text-text-muted">
                                {changedDays.length > 0
                                  ? `${changedDays.length} ngày thay đổi`
                                  : '7 ngày'}
                              </span>
                            </div>
                            <PaginatedRows rows={rowsToShow}>
                              {(pageRows) => (
                                <ul className="divide-y divide-white/[0.06] font-sans text-[13px]">
                                  {pageRows.map((d) => {
                                    const beforeText = formatOpeningHourSlot(oldMap.get(d))
                                    const afterText = formatOpeningHourSlot(newMap.get(d))
                                    return (
                                      <li
                                        key={d}
                                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                                      >
                                        <span className="font-medium text-text-primary">
                                          {WEEKDAY_VN_MAP[d]}
                                        </span>
                                        <div className="flex items-center gap-2 tabular-nums">
                                          <span className="rounded-[4px] bg-rose-500/12 px-2 py-0.5 text-[12px] text-rose-300 line-through">
                                            {beforeText}
                                          </span>
                                          <span className="text-text-muted">→</span>
                                          <span className="rounded-[4px] bg-emerald-500/15 px-2 py-0.5 text-[12px] font-semibold text-emerald-300">
                                            {afterText}
                                          </span>
                                        </div>
                                      </li>
                                    )
                                  })}
                                </ul>
                              )}
                            </PaginatedRows>
                          </div>
                        )
                      }

                      return (
                        <div
                          key={key}
                          className="overflow-hidden rounded-[8px] border border-white/[0.09] bg-[#161822]"
                        >
                          <div className="border-b border-white/[0.07] px-4 py-2 font-sans text-[12px] font-semibold text-text-primary">
                            {fieldLabel}
                          </div>
                          <div className="grid grid-cols-1 divide-y divide-white/[0.06] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                            <div className="bg-rose-500/[0.04] px-4 py-3">
                              <span className="block font-sans text-xs font-medium text-text-muted">
                                Trước
                              </span>
                              <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-[12px] text-rose-300">
                                {formatReadableValue(oldVal)}
                              </pre>
                            </div>
                            <div className="bg-emerald-500/[0.04] px-4 py-3">
                              <span className="block font-sans text-xs font-medium text-text-muted">
                                Sau
                              </span>
                              <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-[12px] text-emerald-300">
                                {formatReadableValue(newVal)}
                              </pre>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <Button type="button" variant="secondary" onClick={() => setSelectedLog(null)}>
                  Đóng
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}
      </div>
    </ManagerPortalLayout>
  )
}
