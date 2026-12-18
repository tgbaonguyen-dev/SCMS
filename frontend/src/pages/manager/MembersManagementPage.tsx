import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { StatusFilter } from '@/components/management/StatusFilter'
import { numberSort, textSort } from '@/features/catalog/sorting'
import { formatDateVn } from '@/utils/date'
import { getEnumMeta, MEMBERSHIP_STATUS_META } from '@/utils/enumLabels'
import type { PagedResult } from '@/types/api.types'
import { accountStatuses, managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { useState } from 'react'
import { ListToolbar } from '@/components/management/ListToolbar'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { Eye, Lock, Unlock } from 'lucide-react'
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
  listManagedMembers,
  listMemberClassOptions,
  loadManagedMemberProfile,
  lockManagedMember,
  unlockManagedMember,
  type MemberFilters,
} from '@/features/members/api/memberManagementApi'
import {
  MemberProfileDialog,
  type ManagedMemberProfile,
  type MemberDirectoryEntry,
} from '@/features/members/components/MemberProfileDialog'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { DeskRegistrationForm } from '@/pages/reception/DeskRegistrationForm'
import { Select } from '@/components/ui/Select'

const membershipFilters = [
  { value: '', label: 'Tất cả gói' },
  { value: 'ACTIVE', label: 'Đang sử dụng' },
  { value: 'EXPIRED', label: 'Đã hết hạn' },
  { value: 'NONE', label: 'Chưa có gói' },
]

const initialFilters: Omit<MemberFilters, 'search' | 'page'> = { membershipStatus: '', status: '' }
// The member code is searchable and shows in the profile, so it gives way first on narrower screens.
const columns = ['Họ và tên', { label: 'Mã HV', className: 'hidden 2xl:table-cell' }, 'Email', 'Gói thành viên', 'Ngày hết hạn', 'Trạng thái', 'Thao tác']

async function loadDirectory(filters: MemberFilters, signal: AbortSignal) {
  const data = await listManagedMembers(filters, signal)
  return { ...data, items: data.items.map(member => ({
    ...member,
    phone: member.phone ?? undefined,
    membership: getEnumMeta(MEMBERSHIP_STATUS_META, member.membershipStatus, 'Chưa có gói').label,
    membershipExpiry: member.membershipEndDate ? formatDateVn(member.membershipEndDate) : undefined,
    classNames: member.activeClassCount == null ? undefined : String(member.activeClassCount),
  })) }
}

interface MembersManagementPageProps {
  onRegister?: () => void
  loadMembers?: (filters: MemberFilters, signal: AbortSignal) => Promise<PagedResult<MemberDirectoryEntry>>
  loadProfile?: (id: number, signal: AbortSignal) => Promise<ManagedMemberProfile | null>
}


/** The directory shows the expiry as dd/MM/yyyy; turn it back into a sortable timestamp. */
function expiryTime(member: MemberDirectoryEntry) {
  const match = member.membershipExpiry?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  return match ? Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])) : null
}

const MEMBER_LOCAL = {
  searchText: (member: MemberDirectoryEntry) => `${member.fullName} ${member.email} ${member.phone ?? ''} ${member.memberCode}`,
  sorts: [
    textSort<MemberDirectoryEntry>('name-asc', 'Tên A → Z', (member) => member.fullName),
    textSort<MemberDirectoryEntry>('name-desc', 'Tên Z → A', (member) => member.fullName, 'desc'),
    textSort<MemberDirectoryEntry>('code-asc', 'Mã HV tăng dần', (member) => member.memberCode),
    textSort<MemberDirectoryEntry>('code-desc', 'Mã HV giảm dần', (member) => member.memberCode, 'desc'),
    textSort<MemberDirectoryEntry>('email-asc', 'Email A → Z', (member) => member.email),
    textSort<MemberDirectoryEntry>('email-desc', 'Email Z → A', (member) => member.email, 'desc'),
    textSort<MemberDirectoryEntry>('membership-asc', 'Gói thành viên A → Z', (member) => member.membership ?? ''),
    textSort<MemberDirectoryEntry>('membership-desc', 'Gói thành viên Z → A', (member) => member.membership ?? '', 'desc'),
    { key: 'expiry-soonest', label: 'Hết hạn sớm nhất', compare: numberSort<MemberDirectoryEntry>('', '', expiryTime).compare },
    { key: 'expiry-latest', label: 'Hết hạn muộn nhất', compare: numberSort<MemberDirectoryEntry>('', '', expiryTime, 'desc').compare },
  ],
  columnSorts: {
    'Họ và tên': { asc: 'name-asc', desc: 'name-desc' },
    'Mã HV': { asc: 'code-asc', desc: 'code-desc' },
    Email: { asc: 'email-asc', desc: 'email-desc' },
    'Gói thành viên': { asc: 'membership-asc', desc: 'membership-desc' },
    'Ngày hết hạn': { asc: 'expiry-soonest', desc: 'expiry-latest' },
  },
}

export function MembersManagementPage({
  loadMembers = loadDirectory,
  loadProfile = loadManagedMemberProfile,
  onRegister,
}: MembersManagementPageProps) {
  const { hasPermission } = usePortalPermissionCheck()
  const directory = useCatalogList(loadMembers, initialFilters, MEMBER_LOCAL)
  const { query: filters, data, setFilter, clear: clearFilters } = directory
  const [selected, setSelected] = useState<MemberDirectoryEntry>()
  const [accountAction, setAccountAction] = useState<{ member: MemberDirectoryEntry; action: AccountAction }>()
  const [registerOpen, setRegisterOpen] = useState(false)
  const [registerBusy, setRegisterBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const classes = useManagementQuery(listMemberClassOptions, { auxiliary: true })
  const searchChanged = directory.searchText.trim() !== filters.search
  const options = classes.resource.status === 'ready' ? classes.resource.data : undefined
  const canLockMember = hasPermission('member.lock')

  async function handleAccountActionConfirm(reason: string) {
    if (!accountAction) return
    const { member, action } = accountAction
    if (action === 'lock') {
      await lockManagedMember(member.id, reason)
      setFeedback(`Đã khóa tài khoản ${member.fullName}.`)
    } else if (action === 'unlock') {
      await unlockManagedMember(member.id, reason)
      setFeedback(`Đã mở khóa tài khoản ${member.fullName}.`)
    }
    setAccountAction(undefined)
    directory.reload()
  }

  return (
    <>
      <ManagementHeading
        title="Quản Lý Hội Viên"
        action={
          hasPermission('member.register') && (
            <Button onClick={() => (onRegister ? onRegister() : setRegisterOpen(true))}>
              Thêm thành viên
            </Button>
          )
        }
      />
      {feedback && (
        <InlineBanner variant="success" title="Thành công" description={feedback} />
      )}
      <ListToolbar label="Tìm thành viên" placeholder="Tìm theo họ tên, email, SĐT hoặc mã thành viên…"
        searchText={directory.searchText} onSearchText={directory.setSearchText} onSubmit={directory.submitSearch} onClear={clearFilters}
        sort={directory.toolbarSort} isFiltered={directory.isFiltered} resultCount={data?.totalCount} instant>
        <ToolbarField label="Gói thành viên">
          <ManagementFilters label="Trạng thái gói thành viên" options={membershipFilters} value={filters.membershipStatus}
          onChange={(membershipStatus) => setFilter({ membershipStatus })} />
        </ToolbarField>
        <StatusFilter label="Trạng thái tài khoản" title="Tài khoản" value={filters.status} onChange={(status) => setFilter({ status })}
          options={accountStatuses} />
        <ToolbarField label="Lớp đang học">
          <Select
            aria-label="Lớp đang học"
            className={`${managementControl} max-w-full`}
            disabled={!options?.length}
            value={filters.classId ?? ''}
            onChange={(event) => setFilter({ classId: event.target.value ? Number(event.target.value) : undefined })}
          >
            <option value="">
              {classes.resource.status === 'loading' ? 'Đang tải lớp…'
                : options?.length ? 'Tất cả lớp' : 'Lớp đang học'}
            </option>
            {options?.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </Select>
        </ToolbarField>
      </ListToolbar>
      {classes.resource.status === 'error' && (
          <InlineBanner variant="error" title="Không tải được danh sách lớp" description={classes.resource.message} actionLabel="Thử lại" onAction={classes.retry} />
        )}
      <ManagementTable
        label="Danh sách thành viên" stickyActions
        headers={columns} columnSorts={directory.columnSorts} sort={directory.tableSort}
        busy={directory.resource.status === 'loading'}
        footer={<ManagementPagination page={filters.page} pageSize={filters.pageSize} totalCount={data?.totalCount} onPage={directory.setPage} onPageSize={directory.setPageSize} />}
      >
        {data?.items.length ? data.items.map((member) => (
          <tr key={member.id} data-testid={`member-${member.id}`} className={managementRow}>
            <td className={`${managementCell} whitespace-nowrap font-semibold text-text-primary`}>{member.fullName}</td>
            <td className={`${managementCell} hidden whitespace-nowrap tabular-nums 2xl:table-cell`}>{member.memberCode}</td>
            <td className={`${managementCell} whitespace-nowrap`}>{member.email}</td>
            <td className={`${managementCell} min-w-32`}>{member.membership || '—'}</td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{member.membershipExpiry ?? '—'}</td>
            <td className={`${managementCell} whitespace-nowrap`}><AccountStatus status={member.status} /></td>
            <td className={`${managementCell} whitespace-nowrap text-right`}>
              <TableActionGroup>
                <TableIconAction
                  label="Chi tiết"
                  aria-label="Chi tiết"
                  icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                  onClick={() => setSelected(member)}
                />
                {canLockMember && (member.status === 'ACTIVE' || member.status === 'LOCKED') && (
                  <TableIconAction
                    label={member.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                    aria-label={member.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                    tone={member.status === 'ACTIVE' ? 'danger' : 'accent'}
                    icon={
                      member.status === 'ACTIVE' ? (
                        <Lock className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Unlock className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                    onClick={() =>
                      setAccountAction({
                        member,
                        action: member.status === 'ACTIVE' ? 'lock' : 'unlock',
                      })
                    }
                  />
                )}
              </TableActionGroup>
            </td>
          </tr>
        )) : (
          <ManagementTableState
            columns={columns.length}
            resource={directory.resource}
            unavailable="Danh sách thành viên chưa khả dụng."
            empty={searchChanged ? 'Nhấn Tìm để xem kết quả mới.' : 'Không có thành viên phù hợp với bộ lọc.'}
            onClear={clearFilters}
            onRetry={directory.reload}
          />
        )}
      </ManagementTable>
      {selected && (
        <MemberProfileDialog
          key={selected.id}
          member={selected}
          loadProfile={loadProfile}
          onSaved={() => directory.reload()}
          onClose={() => setSelected(undefined)}
        />
      )}
      {accountAction && (
        <AccountActionDialog
          action={accountAction.action}
          accountName={accountAction.member.fullName}
          requireUnlockReason
          onConfirm={handleAccountActionConfirm}
          onClose={() => setAccountAction(undefined)}
        />
      )}
      {registerOpen && (
        <ManagementDialog
          title="Thêm Hội Viên Mới"
          size="wide"
          onClose={() => {
            if (!registerBusy) setRegisterOpen(false)
          }}
        >
          <DeskRegistrationForm
            busy={registerBusy}
            setBusy={setRegisterBusy}
            onCreated={(member) => {
              setRegisterOpen(false)
              setFeedback(
                `Đã tạo tài khoản hội viên ${member.fullName} (${member.memberCode}). Hướng dẫn kích hoạt đã được gửi qua email.`,
              )
              directory.reload()
            }}
          />
        </ManagementDialog>
      )}
    </>
  )
}
