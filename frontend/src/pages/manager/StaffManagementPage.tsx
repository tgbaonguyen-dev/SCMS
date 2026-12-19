import type { PagedResult } from '@/types/api.types'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { StatusFilter } from '@/components/management/StatusFilter'
import { dateSort, textSort } from '@/features/catalog/sorting'
import { accountStatuses, managementCell, managementRow } from '@/components/management/managementPresentation'
import { useState } from 'react'
import { ListToolbar } from '@/components/management/ListToolbar'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { CoachProfileDialog } from './CoachProfileDialog'
import { ContactRound, KeyRound, Lock, Pencil, Unlock } from 'lucide-react'
import { AccountActionDialog, type AccountAction } from '@/components/management/AccountActionDialog'
import { AccountStatus } from '@/components/management/AccountStatus'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import {
  ManagementFilters,
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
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
import { useAuth } from '@/hooks/useAuth'

const roleFilters: { value: StaffFilters['roleCode']; label: string }[] = [
  { value: '', label: 'Tất cả nhân sự' },
  { value: 'COACH', label: STAFF_ROLES.COACH },
  { value: 'RECEPTIONIST', label: STAFF_ROLES.RECEPTIONIST },
  { value: 'MANAGER', label: STAFF_ROLES.MANAGER },
]
const initialFilters: Omit<StaffFilters, 'search' | 'page'> = { roleCode: '', status: '' }
const columns = ['Họ và tên', 'Email', 'Số điện thoại', 'Vai trò', 'Trạng thái', 'Thao tác']


const STAFF_LOCAL = {
  searchText: (staff: StaffDirectoryEntry) => `${staff.fullName} ${staff.email} ${staff.phone ?? ''}`,
  sorts: [
    textSort<StaffDirectoryEntry>('name-asc', 'Tên A → Z', (staff) => staff.fullName),
    textSort<StaffDirectoryEntry>('name-desc', 'Tên Z → A', (staff) => staff.fullName, 'desc'),
    textSort<StaffDirectoryEntry>('email-asc', 'Email A → Z', (staff) => staff.email),
    textSort<StaffDirectoryEntry>('email-desc', 'Email Z → A', (staff) => staff.email, 'desc'),
    textSort<StaffDirectoryEntry>('role-asc', 'Vai trò A → Z', (staff) => STAFF_ROLES[staff.roleCode] ?? staff.roleCode),
    textSort<StaffDirectoryEntry>('role-desc', 'Vai trò Z → A', (staff) => STAFF_ROLES[staff.roleCode] ?? staff.roleCode, 'desc'),
    dateSort<StaffDirectoryEntry>('newest', 'Mới thêm gần đây', (staff) => staff.createdAt),
  ],
  columnSorts: {
    'Họ và tên': { asc: 'name-asc', desc: 'name-desc' },
    Email: { asc: 'email-asc', desc: 'email-desc' },
    'Vai trò': { asc: 'role-asc', desc: 'role-desc' },
  },
}

export function StaffManagementPage({
  loadStaff = listManagedStaff,
}: { loadStaff?: (filters: StaffFilters, signal: AbortSignal) => Promise<PagedResult<StaffDirectoryEntry>> }) {
  const { session } = useAuth()
  const list = useCatalogList(loadStaff, initialFilters, STAFF_LOCAL)
  const { query: filters, resource, data, reload: retry, setFilter, clear: clearFilters } = list
  const [coachId, setCoachId] = useState<number>()
  const [form, setForm] = useState<{ staff?: StaffDirectoryEntry }>()
  const [accountAction, setAccountAction] = useState<{ staff: StaffDirectoryEntry; action: AccountAction }>()
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{ staffName: string; email: string; password: string }>()
  const [copied, setCopied] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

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
      <ManagementHeading title="Quản Lý Nhân Sự" action={<Button onClick={() => setForm({})}>Thêm nhân sự</Button>} />
      {feedback && (
        <InlineBanner variant="success" title="Thành công" description={feedback} />
      )}
      <ListToolbar label="Tìm nhân sự" placeholder="Tìm theo họ tên, email hoặc SĐT…"
        searchText={list.searchText} onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={clearFilters}
        sort={list.toolbarSort} isFiltered={list.isFiltered} resultCount={data?.totalCount} instant>
        <ToolbarField label="Vai trò">
          <ManagementFilters label="Vai trò nhân sự" options={roleFilters} value={filters.roleCode} onChange={(roleCode) => setFilter({ roleCode })} />
        </ToolbarField>
        <StatusFilter label="Trạng thái nhân sự" value={filters.status} onChange={(status) => setFilter({ status })}
          options={accountStatuses.filter(({ value }) => value !== 'PENDING_ACTIVATION')} />
      </ListToolbar>
      <ManagementTable label="Danh sách nhân sự" stickyActions headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={resource.status === 'loading'}
        footer={<ManagementPagination page={filters.page} pageSize={filters.pageSize} totalCount={data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />}>
        {data?.items.length ? data.items.map((staff) => (
          <tr key={staff.id} className={managementRow}>
            <td className={`${managementCell} whitespace-nowrap font-semibold text-text-primary`}>{staff.fullName}</td>
            <td className={`${managementCell} whitespace-nowrap`}>{staff.email}</td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{staff.phone || '—'}</td>
            <td className={`${managementCell} whitespace-nowrap`}>{STAFF_ROLES[staff.roleCode]}</td>
            <td className={`${managementCell} whitespace-nowrap`}><AccountStatus status={staff.status} /></td>
            <td className={`${managementCell} whitespace-nowrap text-right`}>
              <TableActionGroup>
                {staff.roleCode === 'COACH' && (
                  <TableIconAction
                    label="Hồ sơ HLV"
                    aria-label={`Hồ sơ HLV ${staff.fullName}`}
                    icon={<ContactRound className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setCoachId(staff.id)}
                  />
                )}
                <TableIconAction
                  label="Sửa"
                  aria-label="Sửa"
                  icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
                  data-testid={`edit-staff-${staff.id}`}
                  onClick={() => setForm({ staff })}
                />
                <TableIconAction
                  label="Đặt lại mật khẩu"
                  aria-label="Đặt lại mật khẩu"
                  icon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setAccountAction({ staff, action: 'reset' })}
                />
                {staff.status === 'LOCKED' && (
                  <TableIconAction
                    label="Mở khóa"
                    aria-label="Mở khóa"
                    tone="accent"
                    icon={<Unlock className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setAccountAction({ staff, action: 'unlock' })}
                  />
                )}
                {staff.status === 'ACTIVE' && String(staff.id) !== session?.user.id && (
                  <TableIconAction
                    label="Khóa"
                    aria-label="Khóa"
                    tone="danger"
                    icon={<Lock className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setAccountAction({ staff, action: 'lock' })}
                  />
                )}
              </TableActionGroup>
            </td>
          </tr>
        )) : (
          <ManagementTableState columns={columns.length} resource={resource}
            unavailable="Danh sách nhân sự chưa khả dụng."
            empty="Không có nhân sự phù hợp với bộ lọc." onRetry={retry} />
        )}
      </ManagementTable>
      {coachId !== undefined && (
        <CoachProfileDialog key={coachId} userId={coachId} onClose={() => setCoachId(undefined)} />
      )}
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
        <ManagementDialog title="Mật khẩu tạm (chỉ hiển thị một lần)" compact onClose={() => setTempPasswordInfo(undefined)}>
          <div className="flex flex-col gap-4">
            <InlineBanner
              variant="warning"
              title="Mật khẩu này sẽ không hiển thị lại"
              description="Hãy sao chép và trao trực tiếp cho nhân sự. Hệ thống sẽ yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên."
            />
            <dl className="grid gap-3 rounded-[8px] border border-white/[0.08] bg-[#111116] p-4 text-sm">
              <div><dt className="text-text-muted">Nhân sự</dt><dd className="font-semibold text-text-primary">{tempPasswordInfo.staffName}</dd></div>
              <div><dt className="text-text-muted">Email đăng nhập</dt><dd className="font-sans text-text-primary">{tempPasswordInfo.email}</dd></div>
              <div>
                <dt className="text-text-muted">Mật khẩu tạm</dt>
                <dd className="mt-1 flex items-center justify-between gap-3 rounded-[6px] border border-brand-orange/30 bg-[#0a0a0d] px-3 py-2 font-sans text-base font-bold tracking-wider tabular-nums text-brand-orange">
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
