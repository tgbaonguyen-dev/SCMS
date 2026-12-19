import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useState } from 'react'
import { Lock, RotateCcw } from 'lucide-react'
import { normalizeSearch } from '@/utils/normalizeSearch'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementHeading,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { ListToolbar } from '@/components/management/ListToolbar'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { Switch } from '@/components/ui/Switch'
import {
  getRolePermissionMatrix,
  resetRolePermissions,
  saveRolePermissions,
  type EditableRoleCode,
} from '@/features/admin/api/rolePermissionsApi'
import { STAFF_ROLES } from '@/features/admin/api/staffManagementApi'
import {
  togglePermission,
  type PermissionCell,
  type PermissionRow,
} from '@/features/admin/components/rolePermissionDraft'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { cn } from '@/utils/cn'

const roles: readonly EditableRoleCode[] = ['COACH', 'RECEPTIONIST']
const headers = ['Quyền thao tác', 'Huấn luyện viên', 'Lễ tân']
const fallbackGroups = ['Thành viên', 'Gói', 'Lớp', 'Thanh toán', 'Đào tạo', 'Hỗ trợ', 'Báo cáo']

function PermissionToggleCell({
  cell,
  label,
  changed,
  onChange,
}: {
  cell: PermissionCell
  label: string
  changed: boolean
  onChange: (enabled: boolean) => void
}) {
  if (cell.isCore) {
    return (
      <span
        title="Quyền lõi hệ thống, không thể tắt"
        className="inline-flex items-center gap-1.5 rounded-[6px] border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-text-muted"
      >
        <Lock className="size-3 text-status-success" aria-hidden="true" />
        <span>Khóa lõi</span>
      </span>
    )
  }

  return (
    <div className="relative inline-flex items-center gap-2.5">
      <Switch
        aria-label={label}
        checked={cell.enabled}
        onCheckedChange={onChange}
      />
      {changed && (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-brand-orange"
          title="Chưa lưu"
        />
      )}
    </div>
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
  const [selectedGroup, setSelectedGroup] = useState<string>('')

  const rows = draft?.base === matrix ? (draft?.rows ?? matrix) : matrix
  const preview = previewState?.base === matrix ? previewState : undefined
  const savedById = new Map(matrix?.map((row) => [row.id, row]))

  const groups = new Map<string, PermissionRow[]>()
  for (const row of rows ?? []) {
    if (row.code === 'message.email') continue
    const group = groups.get(row.group)
    if (group) group.push(row)
    else groups.set(row.group, [row])
  }

  const groupNames = groups.size ? Array.from(groups.keys()) : fallbackGroups
  const activeGroup = selectedGroup && groups.has(selectedGroup) ? selectedGroup : (groupNames[0] ?? '')
  const [permQuery, setPermQuery] = useState('')
  const groupRows = groups.get(activeGroup) ?? []
  const permNeedle = normalizeSearch(permQuery)
  const visibleRows = permNeedle ? groupRows.filter((row) => normalizeSearch(row.name).includes(permNeedle)) : groupRows

  function changesBetween(candidate?: PermissionRow[]) {
    return (candidate ?? []).flatMap((row) =>
      roles.flatMap((role) => {
        const cell = row.roles[role]
        const saved = savedById.get(row.id)?.roles[role]
        return cell && saved && cell.enabled !== saved.enabled
          ? [{ code: row.code, name: row.name, group: row.group, role, enabled: cell.enabled }]
          : []
      }),
    )
  }

  const draftChanges = changesBetween(rows)
  const previewChanges = changesBetween(preview?.rows)

  function groupChangeCount(groupName: string) {
    return draftChanges.filter((c) => c.group === groupName).length
  }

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
        return cell
          ? {
              ...row,
              roles: { ...row.roles, [role]: { ...cell, enabled: cell.isCore || cell.isDefault } },
            }
          : row
      }),
    })
  }

  return (
    <>
      <ManagementHeading
        title="Phân Quyền Vai Trò"
        action={
          <Button
            variant="secondary"
            disabled={!matrix?.length || draftChanges.length > 0}
            onClick={() => setChooseRole(true)}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Khôi phục mặc định
          </Button>
        }
      />

      {notice && (
        <InlineBanner
          variant="success"
          title={notice}
          description="Thay đổi phân quyền đã được áp dụng."
        />
      )}

      <ListToolbar
        label="Tìm quyền thao tác" placeholder="Tìm quyền (không cần gõ dấu)…" searchText={permQuery} onSearchText={setPermQuery}
        instant onSubmit={() => undefined} onClear={() => setPermQuery('')}
        isFiltered={permQuery.trim() !== ''} resultCount={resource.status === 'ready' ? visibleRows.length : undefined}
        tabs={
          <div
            role="tablist"
            aria-label="Phân nhóm quyền theo phân hệ"
            className="flex flex-wrap items-center gap-1"
          >
            {groupNames.map((groupName) => {
              const isActive = groupName === activeGroup
              const count = groups.get(groupName)?.length ?? 0
              const dirty = groupChangeCount(groupName)
              return (
                <button
                  key={groupName}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedGroup(groupName)}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-[6px] px-3.5 py-2 text-[13px] font-medium transition-colors duration-150',
                    isActive
                      ? 'bg-brand-orange font-semibold text-[#09090b]'
                      : 'text-text-secondary hover:bg-white/[0.05] hover:text-text-primary',
                  )}
                >
                  <span>{groupName}</span>
                  {count > 0 && (
                    <span
                      className={cn(
                        'text-xs tabular-nums',
                        isActive ? 'text-[#09090b]/70' : 'text-text-muted',
                      )}
                    >
                      {count}
                    </span>
                  )}
                  {dirty > 0 && (
                    <span
                      aria-label={`${dirty} thay đổi chưa lưu`}
                      className={cn(
                        'size-1.5 rounded-full',
                        isActive ? 'bg-[#09090b]' : 'bg-brand-orange',
                      )}
                    />
                  )}
                </button>
              )
            })}
          </div>
        }
      />
      <ManagementTable label={`Ma trận phân quyền · ${activeGroup}`} headers={headers} busy={resource.status === 'loading'}>
        {visibleRows.length ? (
          visibleRows.map((row) => {
            const parentName = row.parentId != null ? savedById.get(row.parentId)?.name : undefined
            return (
              <tr key={row.id} className={managementRow}>
                <th scope="row" className={`${managementCell} font-medium text-text-primary`}>
                  <div className="flex flex-col gap-0.5">
                    <span>{row.name}</span>
                    {parentName && (
                      <span className="text-xs font-normal text-text-muted">
                        Yêu cầu: {parentName}
                      </span>
                    )}
                  </div>
                </th>
                {roles.map((role) => {
                  const cell = row.roles[role]
                  const savedCell = savedById.get(row.id)?.roles[role]
                  const isDirty = Boolean(cell && savedCell && cell.enabled !== savedCell.enabled)
                  return (
                    <td key={role} className={`${managementCell} w-[180px]`}>
                      {cell && matrix && rows ? (
                        <PermissionToggleCell
                          cell={cell}
                          changed={isDirty}
                          label={`${row.name} · ${STAFF_ROLES[role]}`}
                          onChange={(enabled) =>
                            setDraft({ base: matrix, rows: togglePermission(rows, role, row, enabled) })
                          }
                        />
                      ) : (
                        <span className="text-text-muted/50">—</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })
        ) : (
          <ManagementTableState
            columns={headers.length}
            resource={resource}
            unavailable="Chưa tải được ma trận quyền."
            empty="Chưa có quyền nào trong phân hệ này."
            onRetry={retry}
          />
        )}
      </ManagementTable>

      {/* Action footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border-default bg-bg-card px-4 py-3 backdrop-blur-md">
        <span className="text-xs text-text-muted">
          {draftChanges.length > 0 ? (
            <>
              Đang có <strong className="font-semibold tabular-nums text-brand-orange">{draftChanges.length} thay đổi</strong> chưa lưu
            </>
          ) : (
            'Quản lý có toàn quyền cố định · Thay đổi áp dụng ngay sau khi xác nhận.'
          )}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" disabled={!draftChanges.length} onClick={() => setDraft(undefined)}>
            Hủy thay đổi
          </Button>
          <Button
            disabled={!draftChanges.length || !rows}
            onClick={() => matrix && rows && setPreview({ base: matrix, rows })}
          >
            Xem & lưu ({draftChanges.length})
          </Button>
        </div>
      </div>

      {chooseRole && (
        <ManagementDialog title="Khôi phục quyền mặc định" compact onClose={() => setChooseRole(false)}>
          <div className="flex flex-wrap gap-2">
            {roles.map((role) => (
              <Button key={role} variant="secondary" onClick={() => previewDefaults(role)}>
                {STAFF_ROLES[role]}
              </Button>
            ))}
          </div>
        </ManagementDialog>
      )}
      {preview && (
        <ManagementDialog
          title={preview.resetRole ? 'Xem trước khôi phục mặc định' : 'Xem trước thay đổi quyền'}
          compact
          onClose={closePreview}
        >
          <div className="flex flex-col gap-4">
            {previewChanges.length ? (
              <PaginatedRows rows={previewChanges}>
                {(pageRows) => (
                  <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-[8px] border border-border-default bg-bg-card backdrop-blur-md">
                    {pageRows.map(({ code, name, role, enabled }) => (
                      <li key={`${role}-${code}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                        <span className="text-text-primary">
                          <span className="text-text-muted">{STAFF_ROLES[role]}</span> · {name}
                        </span>
                        <StatusDot label={enabled ? 'Bật' : 'Tắt'} tone={enabled ? 'success' : 'muted'} />
                      </li>
                    ))}
                  </ul>
                )}
              </PaginatedRows>
            ) : (
              <p className="text-sm text-text-secondary">Không có thay đổi để lưu.</p>
            )}
            {savedRoles.length > 0 && (
              <p role="status" className="text-xs text-status-success">
                Đã lưu quyền của {savedRoles.map((role) => STAFF_ROLES[role]).join(', ')}.
              </p>
            )}
            {saveError && <InlineBanner variant="error" title="Chưa lưu được thay đổi" description={saveError} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" disabled={saving} onClick={closePreview}>
                Quay lại
              </Button>
              <Button disabled={saving || !previewChanges.length} onClick={() => void confirmChanges()}>
                {saving ? 'Đang lưu…' : 'Xác nhận'}
              </Button>
            </div>
          </div>
        </ManagementDialog>
      )}
    </>
  )
}
