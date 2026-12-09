import type { PagedResult } from '@/types/api.types'
import { accountStatuses, managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { useCallback, useState, type FormEvent } from 'react'
import { AccountActionDialog, type AccountAction } from '@/components/management/AccountActionDialog'
import { AccountStatus } from '@/components/management/AccountStatus'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementFilters,
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import {
  listManagedStaff,
  lockManagedStaff,
  resetManagedStaffPassword,
  STAFF_ROLES,
  unlockManagedStaff,
  type StaffDirectoryEntry,
  type StaffFilters,
} from '@/features/admin/api/staffManagementApi'
import { CoachUpcomingSessions } from '@/features/admin/components/CoachUpcomingSessions'
import { StaffFormDialog } from '@/features/admin/components/StaffFormDialog'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { useAuth } from '@/hooks/useAuth'

const roleFilters: { value: StaffFilters['roleCode']; label: string }[] = [
  { value: '', label: 'Tất cả nhân sự' },
  { value: 'COACH', label: STAFF_ROLES.COACH },
  { value: 'RECEPTIONIST', label: STAFF_ROLES.RECEPTIONIST },
  { value: 'MANAGER', label: STAFF_ROLES.MANAGER },
]
const initialFilters: StaffFilters = { roleCode: '', status: '', search: '', page: 1 }
const columns = ['Họ và tên', 'Email', 'Vai trò', 'Chuyên môn / Ca làm', 'Phụ trách', 'Trạng thái', 'Thao tác']

export function StaffManagementPage({
  loadStaff = listManagedStaff,
}: { loadStaff?: (filters: StaffFilters, signal: AbortSignal) => Promise<PagedResult<StaffDirectoryEntry>> }) {
  const { session } = useAuth()
  const [filters, setFilters] = useState(initialFilters)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<{ staff?: StaffDirectoryEntry }>()
  const [accountAction, setAccountAction] = useState<{ staff: StaffDirectoryEntry; action: AccountAction }>()
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{ staffName: string; email: string; password: string }>()
  const [copied, setCopied] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback((signal: AbortSignal) => loadStaff(filters, signal), [filters, loadStaff])
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined

  function setFilter(filter: Partial<StaffFilters>) {
    setFilters((previous) => ({ ...previous, ...filter, page: 1 }))
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFilter({ search: search.trim() })
  }

  function clearFilters() {
    setSearch('')
    setFilters(initialFilters)
  }

  async function handleAccountActionConfirm(reason: string) {
    if (!accountAction) return
    const { staff, action } = accountAction
    if (action === 'lock') {
      await lockManagedStaff(staff.id, reason)
      setFeedback(`Đã khóa tài khoản ${staff.fullName}.`)
    } else if (action === 'unlock') {
      await unlockManagedStaff(staff.id, reason || undefined)
      setFeedback(`Đã mở khóa tài khoản ${staff.fullName}.`)
    } else {
      const res = await resetManagedStaffPassword(staff.id)
      setCopied(false)
      setTempPasswordInfo({
        staffName: res.staff.fullName,
        email: res.staff.email,
        password: res.temporaryPassword,
      })
      setFeedback(`Đã đặt lại mật khẩu cho ${staff.fullName}.`)
    }
    setAccountAction(undefined)
    retry()
  }

  async function copyPassword(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <ManagementHeading title="Quản lý nhân sự" description="Quản lý tài khoản Huấn luyện viên, Lễ tân và Quản lý." action={<Button onClick={() => setForm({})}>Thêm nhân sự</Button>} />
      {feedback && (
        <InlineBanner variant="success" title="Thành công" description={feedback} />
      )}
      <div className="flex flex-col gap-3">
        <ManagementFilters label="Vai trò nhân sự" options={roleFilters} value={filters.roleCode} onChange={(roleCode) => setFilter({ roleCode })} />
        <div className="flex flex-wrap gap-2">
          <form onSubmit={submitSearch} className="flex min-w-0 grow basis-[300px] gap-2">
            <input type="search" aria-label="Tìm nhân sự" placeholder="Tìm theo họ tên, email hoặc SĐT…" className={`${managementControl} w-full`} value={search} onChange={(event) => setSearch(event.target.value)} />
            <Button variant="secondary" type="submit">Tìm</Button>
          </form>
          <select aria-label="Trạng thái nhân sự" className={managementControl} value={filters.status} onChange={(event) => setFilter({ status: event.target.value })}>
            {accountStatuses.filter(({ value }) => value !== 'PENDING_ACTIVATION').map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <Button variant="ghost" onClick={clearFilters}>Xóa bộ lọc</Button>
        </div>
      </div>
      <ManagementTable label="Danh sách nhân sự" headers={columns} busy={resource.status === 'loading'}
        footer={<ManagementPagination page={filters.page} totalCount={data?.totalCount} onPage={(page) => setFilters((previous) => ({ ...previous, page }))} />}>
        {data?.items.length ? data.items.map((staff) => (
          <tr key={staff.id} className={managementRow}>
            <td className={managementCell}>
              <span className="block font-semibold text-text-primary">{staff.fullName}</span>
              {staff.phone && <span className="block text-xs text-text-muted">{staff.phone}</span>}
            </td>
            <td className={managementCell}>{staff.email}</td>
            <td className={managementCell}>{STAFF_ROLES[staff.roleCode]}</td>
            <td className={managementCell}>{staff.specialty || '—'}</td>
            <td className={managementCell}>{staff.assignment || '—'}</td>
            <td className={managementCell}><AccountStatus status={staff.status} /></td>
            <td className={`${managementCell} space-x-2`}>
              <Button variant="secondary" onClick={() => setForm({ staff })}>Sửa</Button>
              <Button variant="secondary" onClick={() => setAccountAction({ staff, action: 'reset' })}>Đặt lại mật khẩu</Button>
              {staff.status === 'LOCKED' && <Button variant="secondary" onClick={() => setAccountAction({ staff, action: 'unlock' })}>Mở khóa</Button>}
              {staff.status === 'ACTIVE' && String(staff.id) !== session?.user.id && (
                <Button variant="secondary" onClick={() => setAccountAction({ staff, action: 'lock' })}>Khóa</Button>
              )}
            </td>
          </tr>
        )) : (
          <ManagementTableState columns={columns.length} resource={resource}
            unavailable="Danh sách nhân sự chưa khả dụng."
            empty="Không có nhân sự phù hợp với bộ lọc." onRetry={retry} onClear={clearFilters} />
        )}
      </ManagementTable>
      {form && (
        <StaffFormDialog
          staff={form.staff}
          onClose={() => setForm(undefined)}
          onSaved={(tempPassword) => {
            setForm(undefined)
            if (tempPassword) {
              setCopied(false)
              setTempPasswordInfo(tempPassword)
              setFeedback(`Đã tạo tài khoản nhân sự ${tempPassword.staffName}.`)
            } else {
              setFeedback('Đã cập nhật thông tin nhân sự.')
            }
            retry()
          }}
        />
      )}
      {accountAction && (
        <AccountActionDialog
          action={accountAction.action}
          accountName={accountAction.staff.fullName}
          renderConflict={(code) => code === 'COACH_HAS_UPCOMING_SESSIONS' && <CoachUpcomingSessions coachId={accountAction.staff.id} />}
          onConfirm={handleAccountActionConfirm}
          onClose={() => setAccountAction(undefined)}
        />
      )}
      {tempPasswordInfo && (
        <ManagementDialog title="Mật khẩu tạm (chỉ hiển thị một lần)" onClose={() => setTempPasswordInfo(undefined)}>
          <div className="flex flex-col gap-4">
            <InlineBanner
              variant="warning"
              title="Mật khẩu này sẽ không hiển thị lại"
              description="Hãy sao chép và trao trực tiếp cho nhân sự. Hệ thống sẽ yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên."
            />
            <dl className="grid gap-2 rounded border border-border-divider bg-bg-elevated p-4 text-sm">
              <div><dt className="text-text-muted">Nhân sự</dt><dd className="font-semibold text-text-primary">{tempPasswordInfo.staffName}</dd></div>
              <div><dt className="text-text-muted">Email đăng nhập</dt><dd className="font-mono text-text-primary">{tempPasswordInfo.email}</dd></div>
              <div>
                <dt className="text-text-muted">Mật khẩu tạm</dt>
                <dd className="mt-1 flex items-center justify-between gap-3 rounded border border-brand-orange/40 bg-bg-surface px-3 py-2 font-mono text-base font-bold tracking-wider text-brand-orange">
                  <span data-testid="staff-temporary-password">{tempPasswordInfo.password}</span>
                  <Button variant="secondary" onClick={() => copyPassword(tempPasswordInfo.password)}>
                    {copied ? 'Đã sao chép' : 'Sao chép'}
                  </Button>
                </dd>
              </div>
            </dl>
            <div className="flex justify-end">
              <Button onClick={() => setTempPasswordInfo(undefined)}>Đã lưu mật khẩu</Button>
            </div>
          </div>
        </ManagementDialog>
      )}
    </>
  )
}
