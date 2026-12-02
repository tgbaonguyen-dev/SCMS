import { Fragment, useState } from 'react'
import { permissionsApi } from '@/features/admin/api/adminApi'
import { permissionRoleLabels, permissionRoles, togglePermission, type PermissionRole, type PermissionRow } from '@/features/admin/types/permissions'
import { DialogActions, ManagementDialog } from '@/components/management/ManagementDialog'
import { ListState, ManagementHeading, ManagementTable } from '@/components/management/ManagementList'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { useManagementQuery } from '@/hooks/useManagementQuery'
import { useToast } from '@/hooks/useToast'

export function RbacPermissionsPage() {
  const result = useManagementQuery(permissionsApi.get)
  if (!result.value || result.pending) {
    return <>
      <ManagementHeading title="Phân quyền vai trò" />
      <ListState pending={result.pending} error={result.error} empty={!result.pending && !result.error}
        reload={result.reload} />
    </>
  }
  return <PermissionEditor initial={result.value.rows} initialRevision={result.value.revision} reload={result.reload} />
}

function getPermissionChanges(original: PermissionRow[], proposed: PermissionRow[]) {
  return proposed.flatMap((row, index) => permissionRoles.flatMap((role) => {
    const cell = row.roles[role]
    if (!cell || original[index].roles[role]?.enabled === cell.enabled) return []
    return [{ role, code: row.code, label: row.name, enabled: cell.enabled }]
  }))
}

function PermissionEditor({ initial, initialRevision, reload }: { initial: PermissionRow[]; initialRevision: number; reload: () => void }) {
  const [revision, setRevision] = useState(initialRevision)
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [preview, setPreview] = useState<{ rows: PermissionRow[]; resetRole?: PermissionRole }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { showToast } = useToast()
  const groups = [...new Set(draft.map((row) => row.group))]
  const isDirty = getPermissionChanges(saved, draft).length > 0
  const changes = preview ? getPermissionChanges(saved, preview.rows) : []

  function openPreview(resetRole?: PermissionRole) {
    const rows = resetRole ? saved.map((row) => {
      const cell = row.roles[resetRole]
      return cell ? { ...row, roles: { ...row.roles, [resetRole]: { ...cell, enabled: cell.isDefault } } } : row
    }) : draft
    if (!getPermissionChanges(saved, rows).length) {
      showToast({ variant: 'info', title: 'Không có thay đổi để lưu' })
      return
    }
    setError('')
    setPreview({ rows, resetRole })
  }

  function cancel() {
    setDraft(saved)
    setPreview(undefined)
  }

  async function confirm() {
    if (!preview || busy) return
    setBusy(true)
    setError('')
    try {
      const { rows: current, revision: nextRevision } = await permissionsApi.save(preview.rows, revision)
      setRevision(nextRevision)
      setSaved(current)
      const resetRole = preview.resetRole
      if (resetRole) {
        const otherRole = permissionRoles.find((role) => role !== resetRole)!
        setDraft(current.map((row, index) => {
          const unsaved = draft[index].roles[otherRole]
          return unsaved ? { ...row, roles: { ...row.roles, [otherRole]: unsaved } } : row
        }))
      } else {
        setDraft(current)
      }
      setPreview(undefined)
      showToast({ variant: 'success', title: 'Đã cập nhật phân quyền' })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không lưu được phân quyền.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ManagementHeading title="Phân quyền vai trò" action={<Button onClick={() => openPreview()}>Lưu thay đổi</Button>} />
      <div className="flex flex-wrap justify-between gap-3">
        <p className="self-center text-sm text-text-secondary">{isDirty ? 'Có thay đổi chưa lưu' : 'Quyền lõi luôn bật.'}</p>
        <div className="flex flex-wrap gap-2">
          {permissionRoles.map((role) => <Button key={role} variant="secondary" onClick={() => openPreview(role)}>
            Mặc định · {permissionRoleLabels[role]}
          </Button>)}
          {isDirty && <Button variant="ghost" onClick={cancel}>Hủy thay đổi</Button>}
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded border border-white/10 bg-[#14171d]/[0.78] p-4">
          <p className="font-semibold">Quản lý</p><p className="mt-1 text-sm text-text-secondary">Toàn quyền theo vai trò</p>
        </div>
        {permissionRoles.map((role) => {
          const applicable = draft.filter((row) => row.roles[role])
          const enabled = applicable.filter((row) => row.roles[role]?.enabled).length
          return <div key={role} className="rounded border border-white/10 bg-[#14171d]/[0.78] p-4">
            <p className={role === 'COACH' ? 'font-semibold text-brand-orange' : 'font-semibold text-status-info'}>{permissionRoleLabels[role]}</p>
            <p className="mt-1 text-sm text-text-secondary">{enabled}/{applicable.length} quyền đang bật</p>
          </div>
        })}
      </div>
      <ManagementTable label="Ma trận quyền" columns={['Nhóm & tên quyền', 'Ràng buộc hệ thống', ...permissionRoles.map((role) => permissionRoleLabels[role])]}>
        {groups.map((group) => <Fragment key={group}>
          <tr className="bg-bg-elevated/65"><th colSpan={4} className="px-4 py-2 text-xs uppercase tracking-wide text-brand-orange">{group}</th></tr>
          {draft.filter((row) => row.group === group).map((row) => (
            <tr key={row.id}>
              <td><span className="font-medium">{row.name}</span><div className="text-xs text-text-muted">{row.code}</div></td>
              <td className="text-xs text-text-secondary">
                {row.parentId !== null && `Cần ${draft.find((parent) => parent.id === row.parentId)?.name ?? ''}`}
                {row.parentId === null && (permissionRoles.some((role) => row.roles[role]?.isCore) ? 'Quyền lõi' : '—')}
              </td>
              {permissionRoles.map((role) => {
                const cell = row.roles[role]
                return <td key={role} className="w-[19%]">
                  {cell && <label className="relative inline-flex items-center gap-2">
                    <input type="checkbox" checked={cell.enabled} disabled={cell.isCore}
                      role="switch" aria-label={`${row.code} – ${permissionRoleLabels[role]}`}
                      className="peer absolute left-0 top-1/2 z-10 h-4 w-8 -translate-y-1/2 cursor-pointer opacity-0 disabled:cursor-default"
                      onChange={(event) => {
                        const { checked } = event.target
                        setDraft((previous) => togglePermission(previous, row.id, role, checked))
                      }} />
                    <span aria-hidden="true" className="relative h-4 w-8 shrink-0 rounded-full bg-border-strong after:absolute after:top-0.5 after:left-0.5 after:size-3 after:rounded-full after:bg-white peer-checked:bg-brand-orange peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-orange peer-disabled:bg-status-success/50" />
                    <span className="text-xs text-text-muted">{cell.isCore ? 'Khóa lõi' : cell.enabled ? 'Bật' : 'Tắt'}</span>
                  </label>}
                </td>
              })}
            </tr>
          ))}
        </Fragment>)}
      </ManagementTable>
      {preview && (
        <ManagementDialog title={preview.resetRole ? 'Khôi phục quyền mặc định' : 'Xác nhận thay đổi quyền'} busy={busy} onClose={cancel}>
          <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); void confirm() }}>
            <ul className="grid gap-2 text-sm">
              {changes.map((change) => <li key={`${change.role}-${change.code}`} className="border-b border-border-divider pb-2">
                <strong>{permissionRoleLabels[change.role]}</strong> · {change.label} · <span className={change.enabled ? 'text-status-success' : 'text-status-danger'}>{change.enabled ? 'Bật' : 'Tắt'}</span>
              </li>)}
            </ul>
            {error && <InlineBanner variant="error" title="Không lưu được phân quyền" description={error} actionLabel="Tải lại" onAction={reload} />}
            <DialogActions busy={busy} label="Xác nhận" onClose={cancel} />
          </form>
        </ManagementDialog>
      )}
    </>
  )
}
