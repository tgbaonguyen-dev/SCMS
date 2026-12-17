import { PaginatedRows } from '@/components/management/PaginatedRows'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye } from 'lucide-react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { TableCardSkeleton } from '@/components/ui/Skeleton'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { getAuditLogsApi } from '@/features/reporting/api/managerApi'
import type { AuditLogItemDto } from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { formatDateTimeVn } from '@/utils/date'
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
  { value: 'AI_RECOMMENDATION_CREATED', label: 'Tạo gợi ý bài tập bằng AI' },
  { value: 'AI_RECOMMENDATION_APPLIED', label: 'Áp dụng gợi ý bài tập bằng AI' },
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
  { value: 'AI_RECOMMENDATION', label: 'Gợi ý bài tập bằng AI' },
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
  const [actorId, setActorId] = useState('')
  const [action, setAction] = useState('')
  const [entityType, setEntityType] = useState('')
  const [entityId, setEntityId] = useState('')
  const [actionGroup, setActionGroup] = useState('')
  const [sort, setSort] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<AuditLogItemDto[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [selectedLog, setSelectedLog] = useState<AuditLogItemDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadLogs = useCallback(
    async (signal?: AbortSignal) => {
      if (fromDate && toDate && fromDate > toDate) {
        setErrorMsg('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
        return
      }
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getAuditLogsApi(
          {
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            actorId: actorId.trim() || undefined,
            action: action || undefined,
            entityType: entityType || undefined,
            entityId: entityId.trim() || undefined,
            page,
            pageSize: MANAGEMENT_PAGE_SIZE,
            actionGroup: actionGroup || undefined,
            sort,
          },
          signal,
        )
        if (!signal?.aborted) {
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
    [fromDate, toDate, actorId, action, entityType, entityId, page, actionGroup, sort],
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
  }, [loadLogs])

  const diffKeys = useMemo(() => {
    if (!selectedLog) return []
    const keys = new Set<string>([
      ...Object.keys(selectedLog.oldValues ?? {}),
      ...Object.keys(selectedLog.newValues ?? {}),
    ])
    return Array.from(keys)
  }, [selectedLog])

  const totalPages = Math.max(1, Math.ceil(totalCount / MANAGEMENT_PAGE_SIZE))

  const handleResetFilters = () => {
    setFromDate('')
    setToDate('')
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
        {/* Filter Panel */}
        <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[18px] backdrop-blur-md">
          <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Từ thời điểm</span>
              <input
                type="datetime-local"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đến thời điểm</span>
              <input
                type="datetime-local"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Người thực hiện</span>
              <input
                type="text"
                placeholder="Tên, email, SĐT hoặc ID"
                value={actorId}
                onChange={(e) => {
                  setActorId(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary placeholder:text-text-muted transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Loại hành động</span>
              <Select
                value={action}
                onChange={(e) => {
                  setAction(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              >
                {ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đối tượng</span>
              <Select
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              >
                {ENTITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Mã đối tượng</span>
              <input
                type="text"
                placeholder="VD: DH00000845..."
                value={entityId}
                onChange={(e) => {
                  setEntityId(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary placeholder:text-text-muted transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-text-secondary">
              Nhóm thao tác
              <select value={actionGroup} onChange={(e) => { setActionGroup(e.target.value); setPage(1) }}
                className="h-9 rounded-md border border-border-default bg-bg-elevated px-2 text-text-primary">
                <option value="">Tất cả nhóm</option>
                {Object.entries(ACTION_GROUP_LABEL_MAP).map(([value, label]) =>
                  <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-text-secondary">
              Sắp xếp theo thời điểm
              <select value={sort} onChange={(e) => { setSort(e.target.value === 'asc' ? 'asc' : 'desc'); setPage(1) }}
                className="h-9 rounded-md border border-border-default bg-bg-elevated px-2 text-text-primary">
                <option value="desc">Mới nhất trước</option>
                <option value="asc">Cũ nhất trước</option>
              </select>
            </label>
          </div>

          <div className="mt-[14px] flex flex-wrap items-center justify-between gap-[10px] border-t border-white/[0.06] pt-[12px]">
            <span className="font-sans text-[12px] tabular-nums text-text-muted">
              Hiển thị <strong className="text-text-primary">{items.length}</strong> / {totalCount}{' '}
              bản ghi nhật ký (chỉ đọc)
            </span>
            <div className="flex items-center gap-[8px]">
              <Button type="button" variant="secondary" onClick={handleResetFilters}>
                Xóa bộ lọc
              </Button>
            </div>
          </div>
        </section>

        {errorMsg && <InlineBanner variant="error" title="Lỗi tải nhật ký" description={errorMsg} />}

        {/* Read-only Audit Logs Table */}
        {isLoading ? (
          <TableCardSkeleton columns={6} rows={6} label="Đang tải nhật ký thao tác..." />
        ) : (
        <section className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
          {items.length === 0 ? (
            <p className="py-[28px] text-center font-sans text-[14px] text-text-muted">
              Không tìm thấy bản ghi nhật ký phù hợp với bộ lọc hiện tại.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead className="border-b border-white/[0.08] bg-white/[0.02] text-[12px] font-medium text-text-muted">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Thời gian</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Người thực hiện</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Hành động</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Đối tượng</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Tóm tắt</th>
                    <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {items.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="cursor-pointer transition-colors hover:bg-white/[0.03]"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-text-secondary">
                        {formatDateTimeVn(log.occurredAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-medium text-text-primary">{log.actorName}</p>
                        <span className="text-[11px] text-text-muted">
                          {formatActorRoleVn(log.actorRole)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-[6px]">
                          <span className="rounded-[4px] border border-white/[0.08] bg-white/[0.04] px-[7px] py-[2px] font-sans text-[11px] font-semibold text-brand-orange">
                            {formatAuditActionVn(log.action)}
                          </span>
                          {log.isEmergency && (
                            <span className="rounded-full bg-rose-500/20 px-[7px] py-[1px] text-[10px] font-semibold text-rose-400">
                              KHẨN CẤP
                            </span>
                          )}
                        </div>
                        <p className="mt-[2px] text-[11px] text-text-muted">
                          {formatAuditGroupVn(log.actionGroup)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-medium text-text-primary">
                          {formatAuditEntityVn(log.entityType)}
                        </p>
                        <p className="font-mono text-[11px] tabular-nums text-text-muted">
                          {log.entityCode ?? log.entityId}
                        </p>
                      </td>
                      <td className="min-w-[200px] max-w-[360px] break-words px-4 py-3 leading-[1.5] text-text-secondary">
                        {log.summary.replace(log.action, formatAuditActionVn(log.action))}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <TableActionGroup>
                          <TableIconAction
                            label="Xem chi tiết"
                            aria-label="Xem chi tiết"
                            icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedLog(log)
                            }}
                          />
                        </TableActionGroup>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-[10px] border-t border-white/[0.06] bg-white/[0.02] px-4 py-3">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="whitespace-nowrap font-sans text-[13px] tabular-nums text-text-secondary">
                Trang {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Trang sau
              </Button>
            </div>
          )}
        </section>
        )}

        {/* Diff Detail Modal */}
        {selectedLog && (
          <ManagementDialog
            title="Chi tiết thay đổi"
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
                  <span className="text-text-muted">Đối tượng: </span>
                  <strong className="tabular-nums text-text-primary">
                    {formatAuditEntityVn(selectedLog.entityType)} · {selectedLog.entityCode ?? selectedLog.entityId}
                  </strong>
                </div>
                {selectedLog.isEmergency && (
                  <div>
                    <span className="rounded-full bg-rose-500/20 px-[8px] py-[2px] text-[11px] font-semibold text-rose-400">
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
                              <span className="font-sans text-[11px] text-text-muted">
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
                              <span className="block font-sans text-[11px] font-medium text-text-muted">
                                Trước
                              </span>
                              <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[12px] text-rose-300">
                                {formatReadableValue(oldVal)}
                              </pre>
                            </div>
                            <div className="bg-emerald-500/[0.04] px-4 py-3">
                              <span className="block font-sans text-[11px] font-medium text-text-muted">
                                Sau
                              </span>
                              <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[12px] text-emerald-300">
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
