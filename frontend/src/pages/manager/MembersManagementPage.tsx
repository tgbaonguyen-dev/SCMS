import { useCallback, useState } from 'react'
import { membersApi } from '@/features/members/api/membersApi'
import { MemberProfileDialog } from '@/features/members/components/MemberProfileDialog'
import { accountStatusLabels, membershipLabels, type MemberRow } from '@/features/members/types/members'
import { AccountActionDialog } from '@/components/management/ManagementDialog'
import { AccountStatusDot, ListState, ManagementHeading, ManagementSelect, ManagementTable, Pagination } from '@/components/management/ManagementList'
import { filterOptions } from '@/utils/filterOptions'
import { pageSize } from '@/lib/http/pagedResult'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { useManagementQuery } from '@/hooks/useManagementQuery'
import { useToast } from '@/hooks/useToast'
import { formatDateVn } from '@/utils/date'

const defaults = { search: '', status: '', membershipStatus: '', health: '', classId: '', page: 1, pageSize }

export function MembersManagementPage({ canEdit, canLock, canViewHealth, directMemberId, onOpenMember, onCloseMember }: {
  canEdit: boolean
  canLock: boolean
  canViewHealth: boolean
  directMemberId?: string
  onOpenMember?: (id: string) => void
  onCloseMember?: () => void
}) {
  const [query, setQuery] = useState(defaults)
  const [selectedId, setMemberId] = useState<string>()
  const memberId = directMemberId ?? selectedId
  const [statusTarget, setStatusTarget] = useState<MemberRow>()
  const load = useCallback(() => membersApi.list(query), [query])
  const result = useManagementQuery(load)
  const classes = useManagementQuery(membersApi.classOptions)
  const { showToast } = useToast()
  const isFiltered = Boolean(query.search || query.classId || query.status || query.membershipStatus || query.health)

  function filter(key: 'search' | 'classId' | 'status' | 'membershipStatus', value: string) {
    setQuery((previous) => ({ ...previous, [key]: value, health: key === 'membershipStatus' ? '' : previous.health, page: 1 }))
  }

  return (
    <>
      <ManagementHeading title="Quản lý thành viên" />
      <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
        <TextField label="Tìm thành viên" type="search" value={query.search} placeholder="Email, SĐT, mã hoặc họ tên" onChange={(e) => filter('search', e.target.value)} />
        <ManagementSelect label="Trạng thái gói" value={query.membershipStatus} options={filterOptions(membershipLabels)} onChange={(value) => filter('membershipStatus', value)} />
        <ManagementSelect label="Lớp đang học" value={query.classId} options={filterOptions(Object.fromEntries((classes.value ?? []).map(({ id, label }) => [id, label])))} onChange={(value) => filter('classId', value)} />
        <ManagementSelect label="Trạng thái tài khoản" value={query.status} options={filterOptions(accountStatusLabels)} onChange={(value) => filter('status', value)} />
      </div>
      <div aria-label="Bộ lọc nhanh" className="flex flex-wrap gap-2">
        {[
          { label: 'Tất cả', value: '', count: result.value?.counts.all },
          { label: 'Còn gói', value: 'ACTIVE', count: result.value?.counts.active },
          { label: 'Hết gói', value: 'EXPIRED', count: result.value?.counts.expired },
          ...(canViewHealth ? [{ label: 'Chưa khai PAR-Q+', value: 'undeclared', count: result.value?.counts.undeclared }] : []),
        ].map(({ label, value, count }) => {
          const active = (query.health || query.membershipStatus) === value
          return <Button key={label} variant={active ? 'primary' : 'secondary'} aria-pressed={active}
            onClick={() => setQuery((previous) => ({
              ...previous, page: 1, health: value === 'undeclared' ? value : '',
              membershipStatus: value === 'undeclared' ? '' : value,
            }))}>{label}{count !== undefined ? ` (${count})` : ''}</Button>
        })}
      </div>
      <ListState pending={result.pending} error={result.error} empty={!result.value?.items.length}
        reload={result.reload} clear={isFiltered ? () => setQuery(defaults) : undefined} />
      {!result.pending && !!result.value?.items.length && (
        <>
          <ManagementTable label="Danh sách thành viên" columns={['Thành viên', 'Liên hệ', 'Gói thành viên', 'Lớp đang học', ...(canViewHealth ? ['Sức khỏe & PAR-Q+'] : []), 'Tài khoản', 'Thao tác']}>
            {result.value.items.map((row) => (
              <tr key={row.id} className="hover:bg-bg-elevated/60">
                <td><div className="font-semibold">{row.fullName}</div><div className="text-xs text-brand-orange">{row.memberCode}</div></td>
                <td><div>{row.email}</div><div className="text-xs text-text-muted">{row.phone || '—'}</div></td>
                <td>{membershipLabels[row.membershipStatus]}
                  {row.expiresOn && <div className="whitespace-nowrap text-xs text-text-muted">{formatDateVn(row.expiresOn)}</div>}
                </td>
                <td>{row.classIds.map((id) => classes.value?.find((item) => item.id === id)?.label ?? id).join(', ') || '—'}</td>
                {canViewHealth && <td className="text-xs text-text-secondary">
                  {row.healthSummary?.answered ? `PAR-Q+ · ${row.healthSummary.answered}/9` : 'Chưa khai báo'}
                  {row.healthSummary?.bmi !== undefined && <div>BMI {row.healthSummary.bmi.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}</div>}
                </td>}
                <td><AccountStatusDot status={row.status} /></td>
                <td><div className="flex gap-2">
                  <Button className="whitespace-nowrap px-3" variant="secondary" onClick={() => (onOpenMember ?? setMemberId)(row.id)}>Xem hồ sơ</Button>
                  {canLock && row.status !== 'Unactivated' && <Button className="whitespace-nowrap px-3" variant="ghost" onClick={() => setStatusTarget(row)}>
                    {row.status === 'Active' ? 'Khóa' : 'Mở khóa'}
                  </Button>}
                </div></td>
              </tr>
            ))}
          </ManagementTable>
          <Pagination page={query.page} total={result.value.totalCount} onChange={(page) => setQuery((previous) => ({ ...previous, page }))} />
        </>
      )}
      {memberId && <MemberProfileDialog key={memberId} id={memberId} canViewHealth={canViewHealth} canEdit={canEdit} onClose={onCloseMember ?? (() => setMemberId(undefined))}
        onSaved={() => { result.reload(); showToast({ variant: 'success', title: 'Đã cập nhật hồ sơ thành viên' }) }} />}
      {statusTarget && canLock && (
        <AccountActionDialog action={statusTarget.status === 'Active' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
          name={statusTarget.fullName} requireReason onClose={() => setStatusTarget(undefined)}
          onConfirm={async (reason) => {
            const lock = statusTarget.status === 'Active'
            await membersApi.setStatus(statusTarget.id, lock, reason)
            setStatusTarget(undefined)
            if (result.value?.items.length === 1 && query.page > 1 && query.status) {
              setQuery((previous) => ({ ...previous, page: previous.page - 1 }))
            }
            result.reload()
            showToast({ variant: 'success', title: lock ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản' })
          }} />
      )}
    </>
  )
}
