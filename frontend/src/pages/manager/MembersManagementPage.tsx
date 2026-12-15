import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { formatDateVn } from '@/utils/date'
import { getEnumMeta, MEMBERSHIP_STATUS_META } from '@/utils/enumLabels'
import type { PagedResult } from '@/types/api.types'
import { accountStatuses, managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { useCallback, useState, type FormEvent } from 'react'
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
  getManagedMember,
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
  { value: 'ACTIVE', label: 'Còn gói' },
  { value: 'PENDING_START', label: 'Chờ hiệu lực' },
  { value: 'EXPIRED', label: 'Hết gói' },
  { value: 'NONE', label: 'Chưa có gói' },
]

const initialFilters: MemberFilters = { search: '', membershipStatus: '', status: '', page: 1 }
const columns = ['Họ và tên', 'Email', 'Gói thành viên', 'Lớp đang học', 'Sức khỏe & PAR-Q+', 'Trạng thái', 'Thao tác']

async function loadDirectory(filters: MemberFilters, signal: AbortSignal) {
  const data = await listManagedMembers(filters, signal)
  return { ...data, items: data.items.map(member => ({
    ...member,
    phone: member.phone ?? undefined,
    membership: [
      getEnumMeta(MEMBERSHIP_STATUS_META, member.membershipStatus, 'Chưa có gói').label,
      member.membershipEndDate && formatDateVn(member.membershipEndDate),
    ].filter(Boolean).join(' · '),
    classNames: member.activeClassCount == null ? undefined : String(member.activeClassCount),
  })) }
}

interface MembersManagementPageProps {
  onRegister?: () => void
  loadMembers?: (filters: MemberFilters, signal: AbortSignal) => Promise<PagedResult<MemberDirectoryEntry>>
  loadProfile?: (id: number, signal: AbortSignal) => Promise<ManagedMemberProfile | null>
}

export function MembersManagementPage({
  loadMembers = loadDirectory,
  loadProfile = loadManagedMemberProfile,
  onRegister,
}: MembersManagementPageProps) {
  const { hasPermission } = usePortalPermissionCheck()
  const [filters, setFilters] = useState(initialFilters)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<MemberDirectoryEntry>()
  const [accountAction, setAccountAction] = useState<{ member: MemberDirectoryEntry; action: AccountAction }>()
  const [registerOpen, setRegisterOpen] = useState(false)
  const [registerBusy, setRegisterBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback((signal: AbortSignal) => loadMembers(filters, signal), [loadMembers, filters])
  const directory = useManagementQuery(load)
  const classes = useManagementQuery(listMemberClassOptions, { auxiliary: true })
  const data = directory.resource.status === 'ready' ? directory.resource.data : undefined
  const options = classes.resource.status === 'ready' ? classes.resource.data : undefined

  const canLockMember = hasPermission('member.lock')

  function setFilter(filter: Partial<MemberFilters>) {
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
    const { member, action } = accountAction
    if (action === 'lock') {
      await lockManagedMember(member.id, reason)
      setFeedback(`Đã khóa tài khoản ${member.fullName}.`)
    } else if (action === 'unlock') {
      await unlockManagedMember(member.id, reason)
      setFeedback(`Đã mở khóa tài khoản ${member.fullName}.`)
    }
    setAccountAction(undefined)
    directory.retry()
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
      <section className="flex flex-col gap-3 rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={submitSearch} className="flex min-w-0 grow basis-[340px] items-stretch gap-2">
            <input
              type="search"
              aria-label="Tìm thành viên"
              placeholder="Tìm theo họ tên, email, SĐT hoặc mã thành viên…"
              className={`${managementControl} w-full`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Button type="submit" variant="secondary">Tìm</Button>
          </form>
          <ManagementFilters label="Trạng thái gói thành viên" options={membershipFilters} value={filters.membershipStatus} onChange={(membershipStatus) => setFilter({ membershipStatus })} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-3">
          <Select aria-label="Trạng thái tài khoản" className={managementControl} value={filters.status} onChange={(event) => setFilter({ status: event.target.value })}>
            {accountStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
          </Select>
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
          <Button variant="ghost" onClick={clearFilters}>Xóa bộ lọc</Button>
        </div>
        {classes.resource.status === 'error' && (
          <InlineBanner variant="error" title="Không tải được danh sách lớp" description={classes.resource.message} actionLabel="Thử lại" onAction={classes.retry} />
        )}
      </section>
      <ManagementTable
        label="Danh sách thành viên"
        headers={columns}
        busy={directory.resource.status === 'loading'}
        footer={<ManagementPagination page={filters.page} totalCount={data?.totalCount} onPage={(page) => setFilters((previous) => ({ ...previous, page }))} />}
      >
        {data?.items.length ? data.items.map((member) => (
          <tr key={member.id} className={managementRow}>
            <td className={`${managementCell} whitespace-nowrap`}>
              <span className="block font-semibold text-text-primary">{member.fullName}</span>
              <span className="block text-xs tabular-nums text-text-muted">{member.memberCode}{member.phone && ` · ${member.phone}`}</span>
            </td>
            <td className={`${managementCell} whitespace-nowrap`}>{member.email}</td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{member.membership || '—'}</td>
            <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{member.classNames || '—'}</td>
            <td className={`${managementCell} whitespace-nowrap`}>—</td>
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
            empty="Không có thành viên phù hợp với bộ lọc."
            onClear={clearFilters}
            onRetry={directory.retry}
          />
        )}
      </ManagementTable>
      {selected && (
        <MemberProfileDialog
          key={selected.id}
          member={selected}
          loadProfile={loadProfile}
          onSaved={() => directory.retry()}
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
            onOpenExistingMember={hasPermission('member.view') ? async (memberId) => {
              const detail = await getManagedMember(memberId)
              setRegisterOpen(false)
              setSelected({
                id: detail.id, fullName: detail.fullName, email: detail.email, memberCode: detail.memberCode,
                phone: detail.phone ?? undefined, status: detail.status,
              })
            } : undefined}
            onCreated={(member) => {
              setRegisterOpen(false)
              setFeedback(
                `Đã tạo tài khoản hội viên ${member.fullName} (${member.memberCode}). Hướng dẫn kích hoạt đã được gửi qua email.`,
              )
              directory.retry()
            }}
          />
        </ManagementDialog>
      )}
    </>
  )
}
