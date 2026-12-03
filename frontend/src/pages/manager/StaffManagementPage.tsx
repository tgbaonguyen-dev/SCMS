import type { PagedResult } from '@/types/api.types'
import { accountStatuses, managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { useCallback, useState, type FormEvent } from 'react'
import { AccountActionDialog, type AccountAction } from '@/components/management/AccountActionDialog'
import { AccountStatus } from '@/components/management/AccountStatus'
import {
  ManagementFilters,
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
} from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { STAFF_ROLES, type StaffFilters } from '@/features/admin/api/staffManagementApi'
import { StaffFormDialog, type StaffDirectoryEntry } from '@/features/admin/components/StaffFormDialog'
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
  loadStaff,
}: { loadStaff?: (filters: StaffFilters, signal: AbortSignal) => Promise<PagedResult<StaffDirectoryEntry>> }) {
  const { session } = useAuth()
  const [filters, setFilters] = useState(initialFilters)
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<{ staff?: StaffDirectoryEntry }>()
  const [accountAction, setAccountAction] = useState<{ staff: StaffDirectoryEntry; action: AccountAction }>()
  const load = useCallback(async (signal: AbortSignal) => {
    if (!loadStaff) throw new Error('Staff directory unavailable')
    return loadStaff(filters, signal)
  }, [filters, loadStaff])
  const { resource, retry } = useManagementQuery(loadStaff ? load : undefined)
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

  return (
    <>
      <ManagementHeading title="Quản lý nhân sự" description="Quản lý tài khoản Huấn luyện viên, Lễ tân và Quản lý." action={<Button onClick={() => setForm({})}>Thêm nhân sự</Button>} />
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
            unavailable="Danh sách nhân sự chưa khả dụng. Đang chờ API quản trị (SCMS-26)."
            empty="Không có nhân sự phù hợp với bộ lọc." onRetry={retry} onClear={clearFilters} />
        )}
      </ManagementTable>
      {form && <StaffFormDialog staff={form.staff} onClose={() => setForm(undefined)} />}
      {accountAction && <AccountActionDialog action={accountAction.action} accountName={accountAction.staff.fullName} onClose={() => setAccountAction(undefined)} />}
    </>
  )
}
