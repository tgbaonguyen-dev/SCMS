import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { useState } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { getRolePermissionMatrix, resetRolePermissions, saveRolePermissions, type EditableRoleCode } from '@/features/admin/api/rolePermissionsApi'
import { STAFF_ROLES } from '@/features/admin/api/staffManagementApi'
import { togglePermission, type PermissionCell, type PermissionRow } from '@/features/admin/components/rolePermissionDraft'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { cn } from '@/utils/cn'

const roles: readonly EditableRoleCode[] = ['COACH', 'RECEPTIONIST']
const headers = ['Nhóm & tên quyền', 'Ràng buộc hệ thống', 'Huấn luyện viên', 'Lễ tân']
const permissionGroups = ['Thành viên', 'Gói', 'Lớp', 'Thanh toán', 'Đào tạo', 'Hỗ trợ', 'Báo cáo']

function RoleSummary() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div className="rounded border border-border-divider bg-[#14161b] p-4">
        <h2 className="font-semibold">Quản lý</h2>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">Toàn quyền cố định.</p>
      </div>
      <div className="rounded border border-border-divider bg-[#14161b] p-4">
        <h2 className="font-semibold text-brand-orange">Huấn luyện viên</h2>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">Quyền xem sức khỏe áp dụng cho lớp thuộc phạm vi phụ trách.</p>
      </div>
      <div className="rounded border border-border-divider bg-[#14161b] p-4">
        <h2 className="font-semibold text-status-info">Lễ tân</h2>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">Lễ tân không được xem ghi chú chấn thương, PAR-Q+ hoặc chỉ số cơ thể.</p>
      </div>
    </div>
  )
}

function PermissionSwitch({
  cell, label, onChange,
}: { cell: PermissionCell; label: string; onChange: (enabled: boolean) => void }) {
  return (
    <label className="relative inline-flex items-center gap-2">
      <input
        className="peer sr-only"
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={cell.enabled}
        disabled={cell.isCore}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span
        aria-hidden="true"
        className={cn(
          'relative inline-block h-4 w-8 shrink-0 rounded-full bg-border-strong peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-orange',
          'after:absolute after:top-[2px] after:left-[2px] after:size-3 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4',
          cell.isCore ? 'peer-checked:bg-status-success/50' : 'peer-checked:bg-brand-orange',
        )}
      />
      <span className="text-xs">{cell.isCore ? 'Khóa lõi' : cell.enabled ? 'Bật' : 'Tắt'}</span>
    </label>
  )
}

interface MatrixPreview {
  base: PermissionRow[]
  rows: PermissionRow[]
  resetRole?: EditableRoleCode
}

export function RbacPermissionsPage({
  loadMatrix = getRolePermissionMatrix,
}: { loadMatrix?: (signal: AbortSignal) => Promise<PermissionRow[]> }) {
  const { resource, retry } = useManagementQuery(loadMatrix)
  const matrix = resource.status === 'ready' ? resource.data : undefined
  const [draft, setDraft] = useState<{ base: PermissionRow[]; rows: PermissionRow[] }>()
  const [previewState, setPreview] = useState<MatrixPreview>()
  const [chooseRole, setChooseRole] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedRoles, setSavedRoles] = useState<EditableRoleCode[]>([])
  const [saveError, setSaveError] = useState('')
  const [notice, setNotice] = useState('')
  const rows = draft?.base === matrix ? (draft?.rows ?? matrix) : matrix
  const preview = previewState?.base === matrix ? previewState : undefined
  const savedById = new Map(matrix?.map((row) => [row.id, row]))
  const groups = new Map<string, PermissionRow[]>()
  for (const row of rows ?? []) {
    const group = groups.get(row.group)
    if (group) group.push(row)
    else groups.set(row.group, [row])
  }

  function changesBetween(candidate?: PermissionRow[]) {
    return (candidate ?? []).flatMap((row) => roles.flatMap((role) => {
      const cell = row.roles[role]
      const saved = savedById.get(row.id)?.roles[role]
      return cell && saved && cell.enabled !== saved.enabled
        ? [{ code: row.code, name: row.name, role, enabled: cell.enabled }]
        : []
    }))
  }

  const draftChanges = changesBetween(rows)
  const previewChanges = changesBetween(preview?.rows)

  function closePreview() {
    if (saving) return
    if (savedRoles.length) retry()
    setSavedRoles([])
    setSaveError('')
    setPreview(undefined)
  }

  async function confirmChanges() {
    if (!preview || saving) return
    setSaving(true)
    setSaveError('')
    setNotice('')
    const completed = [...savedRoles]
    try {
      if (preview.resetRole) {
        await resetRolePermissions(preview.resetRole)
      } else {
        for (const role of roles) {
          if (completed.includes(role) || !previewChanges.some((change) => change.role === role)) continue
          const enabled = preview.rows.filter((row) => row.roles[role]?.enabled).map((row) => row.code)
          await saveRolePermissions(role, enabled)
          completed.push(role)
        }
      }
      setSavedRoles([])
      setDraft(undefined)
      setPreview(undefined)
      setNotice(preview.resetRole ? 'Đã khôi phục quyền mặc định.' : 'Đã cập nhật phân quyền.')
      retry()
    } catch (error) {
      setSavedRoles(completed)
      setSaveError(error instanceof Error ? error.message : 'Vui lòng thử lại.')
    } finally {
      setSaving(false)
    }
  }

  function previewDefaults(role: EditableRoleCode) {
    if (!matrix) return
    setChooseRole(false)
    setPreview({
      base: matrix,
      resetRole: role,
      rows: matrix.map((row) => {
        const cell = row.roles[role]
        return cell ? {
          ...row, roles: { ...row.roles, [role]: { ...cell, enabled: cell.isCore || cell.isDefault } },
        } : row
      }),
    })
  }

  return (
    <>
      <ManagementHeading
        title="Phân quyền vai trò (35 quyền)"
        description="Quyền Quản lý và Học viên cố định. Cấu hình quyền của Huấn luyện viên và Lễ tân theo quyền lõi và quan hệ cha–con."
        action={<Button disabled={!matrix?.length || draftChanges.length > 0} onClick={() => setChooseRole(true)}>Khôi phục mặc định</Button>}
      />
      <RoleSummary />
      {notice && <p role="status">{notice}</p>}
      <ManagementTable label="Ma trận phân quyền" headers={headers} busy={resource.status === 'loading'}>
        {groups.size ? Array.from(groups, ([group, permissions]) => [
          <tr key={`group-${group}`} className="border-t border-border-divider bg-bg-elevated">
            <th colSpan={headers.length} className={`${managementCell} font-semibold text-text-primary`}>{group}</th>
          </tr>,
          ...permissions.map((row) => (
            <tr key={row.id} className={managementRow}>
              <th scope="row" className={`${managementCell} font-semibold text-text-primary`}>{row.name}</th>
              <td className={managementCell}>
                {row.parentId == null ? '—' : `Cần ${savedById.get(row.parentId)?.name ?? 'quyền cha'}`}
              </td>
              {roles.map((role) => {
                const cell = row.roles[role]
                return (
                  <td key={role} className={managementCell}>
                    {cell && matrix && rows && (
                      <PermissionSwitch
                        cell={cell}
                        label={`${row.name} · ${STAFF_ROLES[role]}`}
                        onChange={(enabled) => setDraft({ base: matrix, rows: togglePermission(rows, role, row, enabled) })}
                      />
                    )}
                  </td>
                )
              })}
            </tr>
          )),
        ]) : (
          <>
            {resource.status === 'unavailable' && permissionGroups.map((group) => (
              <tr key={group} className={managementRow}>
                <th scope="row" className={`${managementCell} font-semibold text-text-primary`}>{group}</th>
                <td className={managementCell}>—</td>
                <td className={managementCell}>—</td>
                <td className={managementCell}>—</td>
              </tr>
            ))}
            <ManagementTableState
              columns={headers.length}
              resource={resource}
              unavailable="Chưa tải được ma trận quyền."
              empty="Chưa có quyền nào để hiển thị."
              onRetry={retry}
            />
          </>
        )}
      </ManagementTable>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={!draftChanges.length} onClick={() => setDraft(undefined)}>Hủy thay đổi</Button>
        <Button disabled={!draftChanges.length || !rows} onClick={() => matrix && rows && setPreview({ base: matrix, rows })}>Xem thay đổi</Button>
      </div>

      {chooseRole && (
        <ManagementDialog title="Khôi phục quyền mặc định" onClose={() => setChooseRole(false)}>
          <div className="flex flex-wrap gap-2">
            {roles.map((role) => <Button key={role} variant="secondary" onClick={() => previewDefaults(role)}>{STAFF_ROLES[role]}</Button>)}
          </div>
        </ManagementDialog>
      )}
      {preview && (
        <ManagementDialog title={preview.resetRole ? 'Xem trước khôi phục mặc định' : 'Xem trước thay đổi quyền'} onClose={closePreview}>
          <div className="flex flex-col gap-4">
            {previewChanges.length ? (
              <ul className="divide-y divide-border-divider rounded border border-border-divider">
                {previewChanges.map(({ code, name, role, enabled }) => (
                  <li key={`${role}-${code}`} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span>{STAFF_ROLES[role]} · {name}</span>
                    <StatusDot label={enabled ? 'Bật' : 'Tắt'} tone={enabled ? 'success' : 'muted'} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-text-secondary">Không có thay đổi để lưu.</p>}
            {savedRoles.length > 0 && <p role="status">Đã lưu quyền của {savedRoles.map((role) => STAFF_ROLES[role]).join(', ')}.</p>}
            {saveError && <InlineBanner variant="error" title="Chưa lưu được thay đổi" description={saveError} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={saving} onClick={closePreview}>Quay lại</Button>
              <Button disabled={saving || !previewChanges.length} onClick={() => void confirmChanges()}>{saving ? 'Đang lưu…' : 'Xác nhận'}</Button>
            </div>
          </div>
        </ManagementDialog>
      )}
    </>
  )
}
