import { useCallback, useEffect, useMemo, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { getAuditLogsApi } from '@/features/reporting/api/managerApi'
import type { AuditLogItemDto } from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { formatDateTimeVn } from '@/utils/date'
import { getEnumMeta, ROLE_CODE_META } from '@/utils/enumLabels'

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
  { value: 'SESSION_CANCELLED', label: 'Hủy buổi học' },
  { value: 'SESSION_PUSHED_TO_END', label: 'Dời buổi học xuống cuối lịch' },
  { value: 'SESSION_SUBSTITUTE_COACH', label: 'Gán huấn luyện viên dạy thay' },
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
  { value: 'ROOM_CREATED', label: 'Thêm phòng' },
  { value: 'ROOM_UPDATED', label: 'Cập nhật phòng' },
  { value: 'ROOM_CLOSURE_CREATED', label: 'Thêm lịch chặn phòng' },
  { value: 'ROOM_CLOSURE_UPDATED', label: 'Cập nhật lịch chặn phòng' },
  { value: 'ROOM_CLOSURE_CANCELLED', label: 'Hủy lịch chặn phòng' },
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
  { value: 'SESSION', label: 'Buổi học' },
  { value: 'User', label: 'Tài khoản' },
  { value: 'Member', label: 'Học viên' },
  { value: 'CLASS', label: 'Lớp học' },
  { value: 'role_permissions', label: 'Quyền của vai trò' },
  { value: 'INVOICE', label: 'Biên nhận' },
  { value: 'ENROLLMENT', label: 'Đăng ký lớp' },
  { value: 'MEMBERSHIP', label: 'Gói đã mua' },
  { value: 'MEMBERSHIP_PLAN', label: 'Gói thành viên' },
  { value: 'ROOM', label: 'Phòng' },
  { value: 'ROOM_CLOSURE', label: 'Lịch chặn phòng' },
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
    setActionGroup('')
    setSort('desc')
    setPage(1)
  }

  return (
    <ManagerPortalLayout
      activeNav="audit-logs"
      badgeText="NHẬT KÝ THAO TÁC"
      title="Nhật ký thao tác hệ thống"
      subtitle="Tra cứu lịch sử toàn bộ thao tác quan trọng (chỉ ghi mới, không thể sửa hoặc xóa). Nhấn vào từng dòng để xem chi tiết so sánh dữ liệu trước và sau khi thay đổi."
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Filter Panel */}
        <section className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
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
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Loại hành động</span>
              <select
                value={action}
                onChange={(e) => {
                  setAction(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                {ACTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đối tượng</span>
              <select
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value)
                  setPage(1)
                }}
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              >
                {ENTITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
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
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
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

          <div className="mt-[12px] flex flex-wrap items-center justify-between gap-[10px]">
            <span className="font-sans text-[12px] text-text-muted">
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
        <section className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
          {items.length === 0 ? (
            <p className="py-[28px] text-center font-sans text-[14px] text-text-muted">
              Không tìm thấy bản ghi nhật ký phù hợp với bộ lọc hiện tại.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border-default text-[11px] uppercase tracking-[0.5px] text-text-muted">
                    <th className="py-[10px] pr-[12px]">Thời gian</th>
                    <th className="py-[10px] px-[10px]">Người thực hiện</th>
                    <th className="py-[10px] px-[10px]">Hành động</th>
                    <th className="py-[10px] px-[10px]">Đối tượng</th>
                    <th className="py-[10px] px-[10px]">Tóm tắt</th>
                    <th className="py-[10px] pl-[10px] text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {items.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => setSelectedLog(log)}
                      className="cursor-pointer transition-colors hover:bg-bg-elevated/75"
                    >
                      <td className="whitespace-nowrap py-[12px] pr-[12px] font-mono text-[12px] text-text-secondary">
                        {formatDateTimeVn(log.occurredAt)}
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <p className="font-medium text-text-primary">{log.actorName}</p>
                        <span className="text-[11px] text-text-muted">
                          {formatActorRoleVn(log.actorRole)}
                        </span>
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <div className="flex flex-wrap items-center gap-[6px]">
                          <span className="rounded-[4px] bg-bg-elevated px-[7px] py-[2px] font-sans text-[11px] font-semibold text-brand-orange">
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
                      <td className="py-[12px] px-[10px]">
                        <p className="font-medium text-text-primary">
                          {formatAuditEntityVn(log.entityType)}
                        </p>
                        <p className="font-mono text-[11px] text-text-muted">{log.entityCode ?? log.entityId}</p>
                      </td>
                      <td className="max-w-[320px] py-[12px] px-[10px] text-text-secondary">
                        {log.summary.replace(log.action, formatAuditActionVn(log.action))}
                      </td>
                      <td className="py-[12px] pl-[10px] text-right">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedLog(log)
                          }}
                        >
                          Xem chi tiết
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-[16px] flex items-center justify-end gap-[10px] border-t border-border-default pt-[12px]">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="font-sans text-[13px] text-text-secondary">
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

        {/* Diff Detail Modal */}
        {selectedLog && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-diff-modal-title"
          >
            <div className="flex max-h-[85vh] w-full max-w-[760px] flex-col gap-[16px] overflow-y-auto rounded-[10px] border border-border-default bg-bg-surface p-[24px]">
              <div className="flex items-start justify-between gap-[12px] border-b border-border-default pb-[14px]">
                <div>
                  <p className="font-sans text-[12px] font-semibold text-brand-orange">
                    #{selectedLog.id} · {formatAuditActionVn(selectedLog.action)}
                  </p>
                  <h2
                    id="audit-diff-modal-title"
                    className="mt-[4px] font-display text-[22px] font-bold uppercase text-text-primary"
                  >
                    Chi tiết thay đổi
                  </h2>
                </div>
                <Button type="button" variant="secondary" onClick={() => setSelectedLog(null)}>
                  Đóng
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-[10px] rounded-[6px] border border-border-default bg-bg-elevated p-[14px] font-sans text-[13px] sm:grid-cols-2">
                <div>
                  <span className="text-text-muted">Thời gian: </span>
                  <strong className="text-text-primary">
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
                  <strong className="text-text-primary">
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
                <h3 className="mb-[10px] font-sans text-[13px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                  So sánh giá trị trước và sau thay đổi
                </h3>
                {diffKeys.length === 0 ? (
                  <p className="rounded-[6px] border border-border-default bg-bg-elevated p-[14px] font-sans text-[13px] text-text-muted">
                    Bản ghi này không có dữ liệu so sánh trước và sau thay đổi.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-[6px] border border-border-default">
                    <table className="w-full border-collapse text-left font-sans text-[13px]">
                      <thead>
                        <tr className="border-b border-border-default bg-bg-elevated text-[11px] uppercase text-text-muted">
                          <th className="p-[10px]">Trường dữ liệu</th>
                          <th className="p-[10px]">Giá trị trước</th>
                          <th className="p-[10px]">Giá trị sau</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-default">
                        {diffKeys.map((key) => (
                          <tr key={key}>
                            <td className="p-[10px] font-mono text-[12px] font-semibold text-text-primary">
                              {key}
                            </td>
                            <td className="bg-rose-500/5 p-[10px] font-mono text-[12px] text-rose-300 break-all">
                              {formatDiffValue(selectedLog.oldValues?.[key])}
                            </td>
                            <td className="bg-emerald-500/5 p-[10px] font-mono text-[12px] text-emerald-300 break-all">
                              {formatDiffValue(selectedLog.newValues?.[key])}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </ManagerPortalLayout>
  )
}
