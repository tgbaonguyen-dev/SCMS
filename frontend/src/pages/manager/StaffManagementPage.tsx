import { useCallback, useEffect, useRef, useState } from 'react'
import { StaffFormDialog } from '@/features/admin/components/StaffFormDialog'
import { TemporaryPasswordDialog } from '@/features/admin/components/TemporaryPasswordDialog'
import { staffApi } from '@/features/admin/api/adminApi'
import { staffRoleLabels, type StaffRow, type UpcomingSession } from '@/features/admin/types/staff'
import { accountStatusLabels } from '@/features/members/types/members'
import { AccountActionDialog, ManagementDialog } from '@/components/management/ManagementDialog'
import { AccountStatusDot, ListState, ManagementHeading, ManagementSelect, ManagementTable, Pagination } from '@/components/management/ManagementList'
import { filterOptions } from '@/utils/filterOptions'
import { pageSize } from '@/lib/http/pagedResult'
import { TextField } from '@/components/ui/TextField'
import { Button } from '@/components/ui/Button'
import { useManagementQuery } from '@/hooks/useManagementQuery'
import { ApiError } from '@/lib/http/httpClient'
import { useAuth } from '@/hooks/useAuth'
import { LOGOUT_REASON } from '@/features/auth/types/auth.types'
import { setMockRefreshPaused } from '@/features/auth/api/mockSessionRefresh'
import { useToast } from '@/hooks/useToast'

const defaults = { search: '', roleCode: '', status: '', page: 1, pageSize }
const sessionDate = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
})

type StaffDialog =
  | { kind: 'form'; staff?: StaffRow }
  | { kind: 'action'; staff: StaffRow; action: 'lock' | 'unlock' | 'reset' }
  | { kind: 'password'; value: string; selfReset?: boolean }
  | { kind: 'conflict'; sessions: UpcomingSession[] }

export function StaffManagementPage() {
  const [query, setQuery] = useState(defaults)
  const [dialog, setDialog] = useState<StaffDialog>()
  const load = useCallback(() => staffApi.list(query), [query])
  const result = useManagementQuery(load)
  const { showToast } = useToast()
  const { session, clearSession } = useAuth()
  const selfResetInProgress = useRef(false)
  useEffect(() => () => {
    if (selfResetInProgress.current) setMockRefreshPaused(false)
  }, [])
  const close = () => {
    setDialog(undefined)
    if (dialog?.kind === 'password' && dialog.selfReset) {
      selfResetInProgress.current = false
      setMockRefreshPaused(false)
      clearSession(LOGOUT_REASON.SessionExpired)
    }
  }

  function filter(key: 'search' | 'roleCode' | 'status', value: string) {
    setQuery((previous) => ({ ...previous, [key]: value, page: 1 }))
  }

  async function perform(action: 'lock' | 'unlock' | 'reset', staff: StaffRow, reason: string) {
    if (action === 'reset') {
      const selfReset = staff.id === session?.user.id
      if (selfReset) {
        selfResetInProgress.current = true
        setMockRefreshPaused(true)
      }
      try {
        const response = await staffApi.resetPassword(staff.id)
        setDialog({ kind: 'password', value: response.temporaryPassword, selfReset })
        if (!selfReset) result.reload()
      } catch (error) {
        if (selfReset) {
          selfResetInProgress.current = false
          setMockRefreshPaused(false)
        }
        throw error
      }
      return
    }
    try {
      await staffApi.setStatus(staff.id, action === 'lock', reason || undefined)
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status !== 409 || !Array.isArray(cause.upcomingSessions)) throw cause
      setDialog({ kind: 'conflict', sessions: cause.upcomingSessions as UpcomingSession[] })
      return
    }
    close()
    if (result.value?.items.length === 1 && query.page > 1 && query.status) {
      setQuery((previous) => ({ ...previous, page: previous.page - 1 }))
    }
    result.reload()
    showToast({ variant: 'success', title: action === 'lock' ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản' })
  }

  return (
    <>
      <ManagementHeading title="Quản lý nhân sự" action={<Button onClick={() => setDialog({ kind: 'form' })}>Thêm nhân sự</Button>} />
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <TextField label="Tìm nhân sự" type="search" placeholder="Họ tên, email hoặc SĐT" value={query.search}
          onChange={(event) => filter('search', event.target.value)} />
        <ManagementSelect label="Trạng thái tài khoản" value={query.status} options={filterOptions(accountStatusLabels)} onChange={(value) => filter('status', value)} />
      </div>
      <div aria-label="Lọc theo vai trò" className="flex flex-wrap gap-2">
        {filterOptions(staffRoleLabels).map(({ label, value }) => {
          const count = result.value?.counts[(value || 'all') as keyof NonNullable<typeof result.value>['counts']]
          const active = query.roleCode === value
          return <Button key={value} aria-pressed={active} variant={active ? 'primary' : 'secondary'}
            onClick={() => filter('roleCode', value)}>{label}{count !== undefined ? ` (${count})` : ''}</Button>
        })}
      </div>
      <ListState pending={result.pending} error={result.error} empty={!result.value?.items.length} reload={result.reload}
        clear={query.search || query.roleCode || query.status ? () => setQuery(defaults) : undefined} />
      {!result.pending && !!result.value?.items.length && (
        <>
          <ManagementTable label="Danh sách nhân sự" columns={['Họ tên', 'Liên hệ', 'Vai trò', 'Tài khoản', 'Thao tác']}>
            {result.value.items.map((staff) => (
              <tr key={staff.id} className="hover:bg-bg-elevated/60">
                <td className="font-semibold">{staff.fullName}</td>
                <td><div>{staff.email}</div><div className="text-xs text-text-muted">{staff.phone || '—'}</div></td>
                <td>{staffRoleLabels[staff.roleCode]}</td>
                <td><AccountStatusDot status={staff.status} />
                  {staff.mustChangePassword && <div className="text-xs text-text-muted">Chờ đổi mật khẩu tạm</div>}
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <Button className="px-3" variant="secondary" onClick={() => setDialog({ kind: 'form', staff })}>Sửa</Button>
                    <details className="max-w-52">
                      <summary aria-label={`Thao tác với ${staff.fullName}`}
                        className="cursor-pointer rounded border border-white/10 bg-bg-elevated px-3 py-2 focus-visible:outline-brand-orange">⋯</summary>
                      <div className="mt-1 grid gap-1 rounded border border-border-divider bg-bg-surface p-1">
                        {staff.status !== 'Unactivated' && (
                          <Button className="px-3" variant="ghost" onClick={() => {
                            setDialog({ kind: 'action', staff, action: staff.status === 'Active' ? 'lock' : 'unlock' })
                          }}>{staff.status === 'Active' ? 'Khóa' : 'Mở khóa'}</Button>
                        )}
                        <Button className="px-3" variant="ghost" onClick={() => {
                          setDialog({ kind: 'action', staff, action: 'reset' })
                        }}>Đặt lại mật khẩu</Button>
                      </div>
                    </details>
                  </div>
                </td>
              </tr>
            ))}
          </ManagementTable>
          <Pagination page={query.page} total={result.value.totalCount} onChange={(page) => setQuery((previous) => ({ ...previous, page }))} />
        </>
      )}
      {dialog?.kind === 'form' && <StaffFormDialog staff={dialog.staff} onClose={close} onSaved={(password) => {
        result.reload()
        if (password) {
          setQuery(defaults)
          setDialog({ kind: 'password', value: password })
        } else {
          close()
          showToast({ variant: 'success', title: 'Đã cập nhật nhân sự' })
        }
      }} />}
      {dialog?.kind === 'password' && <TemporaryPasswordDialog password={dialog.value} onClose={close} />}
      {dialog?.kind === 'action' && (
        <AccountActionDialog action={{ lock: 'Khóa nhân sự', unlock: 'Mở khóa nhân sự', reset: 'Đặt lại mật khẩu' }[dialog.action]}
          name={dialog.staff.fullName} requireReason={dialog.action === 'lock'} onClose={close}
          onConfirm={(reason) => perform(dialog.action, dialog.staff, reason)} />
      )}
      {dialog?.kind === 'conflict' && (
        <ManagementDialog title="Huấn luyện viên còn buổi chưa diễn ra" onClose={close}>
          <p className="mb-3 text-text-secondary">Đổi người phụ trách hoặc gán dạy thay trước khi khóa tài khoản.</p>
          <ul className="grid gap-3">
            {dialog.sessions.map((session) => <li key={session.id} className="border-b border-border-divider pb-2">
              <strong>{session.className}</strong>
              <p className="text-sm text-text-secondary">{sessionDate.format(new Date(session.startsAt))} · {session.assignment}</p>
            </li>)}
          </ul>
        </ManagementDialog>
      )}
    </>
  )
}
