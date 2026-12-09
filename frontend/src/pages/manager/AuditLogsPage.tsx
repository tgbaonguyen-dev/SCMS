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
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface AuditLogsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const ACTION_OPTIONS = [
  { value: '', label: 'Tất cả hành động' },
  { value: 'SYSTEM_SETTING_UPDATED', label: 'Cập nhật cấu hình hệ thống' },
  { value: 'CASH_PAYMENT_COLLECTED', label: 'Thu tiền mặt tại quầy' },
  { value: 'SESSION_RESCHEDULED', label: 'Đổi lịch buổi học' },
  { value: 'ATTENDANCE_SAVED', label: 'Lưu điểm danh buổi học' },
  { value: 'ACCOUNT_LOCKED', label: 'Khóa tài khoản' },
]

const ENTITY_OPTIONS = [
  { value: '', label: 'Tất cả đối tượng' },
  { value: 'SystemSetting', label: 'Cấu hình hệ thống' },
  { value: 'Order', label: 'Đơn hàng' },
  { value: 'Session', label: 'Buổi học' },
  { value: 'User', label: 'Tài khoản' },
  { value: 'Class', label: 'Lớp học' },
]

const ACTION_LABEL_MAP: Record<string, string> = Object.fromEntries(
  ACTION_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
)

const ENTITY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  ENTITY_OPTIONS.filter((o) => o.value).map((o) => [o.value, o.label]),
)

const ACTION_GROUP_LABEL_MAP: Record<string, string> = {
  SYSTEM: 'Hệ thống',
  SETTINGS: 'Cấu hình',
  PAYMENT: 'Thanh toán',
  PAYMENTS: 'Thanh toán',
  BILLING: 'Thanh toán',
  SCHEDULING: 'Lịch học',
  TRAINING: 'Đào tạo',
  IDENTITY: 'Tài khoản & Phân quyền',
  MEMBERSHIP: 'Gói thành viên',
  SUPPORT: 'Hỗ trợ',
  CATALOG: 'Danh mục',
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

const FIELD_LABEL_VN: Record<string, string> = {
  'center.opening_hours': 'Giờ mở cửa trung tâm',
  'auth.otp_expiry_minutes': 'Thời hạn mã OTP',
  'auth.otp_max_attempts': 'Số lần nhập sai OTP tối đa',
  'auth.login_max_failed_attempts': 'Số lần sai mật khẩu tối đa',
  'membership.max_remaining_days': 'Thời hạn gói cộng dồn tối đa',
  'payment.order_expiry_minutes': 'Thời hạn đơn chờ thanh toán',
  'ai.daily_limit_per_coach': 'Giới hạn gợi ý AI/ngày',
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
  const [page, setPage] = useState(1)
  const pageSize = 50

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
            pageSize,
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
    [fromDate, toDate, actorId, action, entityType, entityId, page],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadLogs(controller.signal)
    }, 0)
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

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const handleResetFilters = () => {
    setFromDate('')
    setToDate('')
    setActorId('')
    setAction('')
    setEntityType('')
    setEntityId('')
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
              <span>Từ ngày</span>
              <DatePicker
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-white/[0.1] bg-[#111116] px-[10px] font-sans text-[13px] text-text-primary transition-colors hover:border-white/[0.18] focus:border-brand-orange/80 focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đến ngày</span>
              <DatePicker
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
                placeholder="Tên hoặc ID..."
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
              <Button
                type="button"
                variant="primary"
                isLoading={isLoading}
                loadingText="Đang lọc..."
                onClick={() => {
                  void loadLogs()
                }}
              >
                Lọc nhật ký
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
                        <p className="font-mono text-[11px] tabular-nums text-text-muted">{log.entityId}</p>
                      </td>
                      <td className="min-w-[200px] max-w-[360px] break-words px-4 py-3 leading-[1.5] text-text-secondary">
                        {log.summary}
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
                    {formatAuditEntityVn(selectedLog.entityType)} · {selectedLog.entityId}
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
                  <span className="text-text-primary">{selectedLog.summary}</span>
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
                      const fieldLabel = FIELD_LABEL_VN[key] ?? key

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
                            <ul className="divide-y divide-white/[0.06] font-sans text-[13px]">
                              {rowsToShow.map((d) => {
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
