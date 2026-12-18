import { useState, type ReactNode } from 'react'
import { textSort } from '@/features/catalog/sorting'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { Eye, UserRound } from 'lucide-react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { ManagementTable, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import type { ClassRosterItem } from '@/features/scheduling/types/classManagement.types'
import { formatGenderVn } from '@/utils/enumLabels'

const WITHHELD = 'Chưa được xem'

/**
 * Paid members of a class as a Coach may see them. The table keeps identity only (a warning icon marks a health
 * flag); goals, injury notes and the health declaration live in the detail dialog. A blank value never reads as "healthy":
 * withheld, not recorded and "no warning flag" are told apart.
 */
const ROSTER_SORTS = [
  textSort<ClassRosterItem>('name-asc', 'Tên A → Z', (item) => item.memberName),
  textSort<ClassRosterItem>('name-desc', 'Tên Z → A', (item) => item.memberName, 'desc'),
  textSort<ClassRosterItem>('code-asc', 'Mã HV tăng dần', (item) => item.memberCode),
  textSort<ClassRosterItem>('code-desc', 'Mã HV giảm dần', (item) => item.memberCode, 'desc'),
] as const
const ROSTER_COLUMN_SORTS = {
  'Mã HV': { asc: 'code-asc', desc: 'code-desc' },
  'Học viên': { asc: 'name-asc', desc: 'name-desc' },
}

export function CoachRosterTable({ roster, permissionsKnown, canViewInjury, canViewHealth, onOpenProfile }: {
  roster: ClassRosterItem[]
  /** False while the account's permissions are unknown: health columns stay hidden. */
  permissionsKnown: boolean
  canViewInjury: boolean
  canViewHealth: boolean
  onOpenProfile?: (memberId: number) => void
}) {
  const [viewing, setViewing] = useState<ClassRosterItem>()
  const headers = ['Mã HV', 'Học viên', 'Giới tính', { label: 'Tuổi', align: 'right' as const },
    { label: 'Thao tác', align: 'right' as const }]
  const notes = !permissionsKnown
    ? ['Chưa xác minh được quyền xem thông tin sức khỏe nên phần này đang ẩn.']
    : [
        canViewInjury ? undefined : 'Ghi chú chấn thương đang ẩn vì tài khoản chưa được cấp quyền xem.',
        canViewHealth
          ? 'Không có cờ cảnh báo không có nghĩa là học viên đủ sức khỏe: học viên có thể chưa khai báo.'
          : 'Cảnh báo khai báo sức khỏe đang ẩn vì tài khoản chưa được cấp quyền xem.',
      ].filter((note) => note !== undefined)

  return (
    <div className="flex flex-col gap-2">
      <PaginatedRows rows={roster} searchText={(item) => `${item.memberName} ${item.memberCode ?? ''}`}
        searchLabel="Tìm học viên trong lớp" searchPlaceholder="Tên hoặc mã học viên" sorts={ROSTER_SORTS} sortInHeaders>
        {(pageRows) => (
          <ManagementTable label="Học viên đã thanh toán" headers={headers} columnSorts={ROSTER_COLUMN_SORTS}>
            {pageRows.length ? pageRows.map((item) => {
              const flagged = canViewHealth && item.hasHealthFlag === true
              return (
                <tr key={item.enrollmentId} className={managementRow}>
                  <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{item.memberCode}</td>
                  <td className={managementCell}>
                    <span className="flex items-center gap-1.5 font-semibold text-text-primary">
                      {item.memberName}
                      {flagged && <WarningIcon label={`Cảnh báo khai báo sức khỏe của ${item.memberName}`} />}
                    </span>
                  </td>
                  <td className={`${managementCell} whitespace-nowrap`}>{formatGenderVn(item.gender)}</td>
                  <td className={`${managementCell} whitespace-nowrap text-right tabular-nums`}>{item.age ?? '—'}</td>
                  <td className={`${managementCell} text-right`}>
                    <TableActionGroup>
                      <TableIconAction label={`Xem chi tiết học viên ${item.memberName}`}
                        icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setViewing(item)} />
                      {onOpenProfile && (
                        <TableIconAction label={`Hồ sơ tập luyện của ${item.memberName}`}
                          icon={<UserRound className="h-4 w-4" aria-hidden="true" />}
                          onClick={() => onOpenProfile(item.memberId)} />
                      )}
                    </TableActionGroup>
                  </td>
                </tr>
              )
            }) : (
              <tr className={managementRow}><td colSpan={headers.length} className="px-4 py-8">
                {roster.length ? 'Không có học viên phù hợp.' : 'Chưa có học viên đã thanh toán.'}
              </td></tr>
            )}
          </ManagementTable>
        )}
      </PaginatedRows>
      {viewing && (
        <RosterDetailDialog item={viewing} canViewInjury={canViewInjury} canViewHealth={canViewHealth}
          onOpenProfile={onOpenProfile} onClose={() => setViewing(undefined)} />
      )}
      {roster.length > 0 && notes.map((note) => <p key={note} className="text-xs text-text-muted">{note}</p>)}
    </div>
  )
}

function RosterDetailDialog({ item, canViewInjury, canViewHealth, onOpenProfile, onClose }: {
  item: ClassRosterItem
  canViewInjury: boolean
  canViewHealth: boolean
  onOpenProfile?: (memberId: number) => void
  onClose: () => void
}) {
  // The server sends the AI consent flag only when it releases this member's sensitive fields.
  const released = item.aiConsent != null
  const health = item.hasHealthFlag === true
    ? <span className="font-medium text-status-warning">Có cảnh báo PAR-Q+</span>
    : <span className="text-text-muted">{item.hasHealthFlag === false ? 'Không có cờ cảnh báo' : WITHHELD}</span>
  return (
    <ManagementDialog title={item.memberName} onClose={onClose} compact
      description={`${item.memberCode} · ${formatGenderVn(item.gender)}${item.age != null ? ` · ${item.age} tuổi` : ''}`}
      footer={<div className="flex flex-wrap gap-2">
        {onOpenProfile && <Button type="button" onClick={() => onOpenProfile(item.memberId)}>Mở hồ sơ tập luyện</Button>}
        <Button type="button" variant="secondary" onClick={onClose}>Đóng</Button>
      </div>}>
      <dl className="flex flex-col gap-5 text-sm">
        <Field label="Mục tiêu tập luyện">
          <Value value={released ? item.trainingGoal : undefined} missing={released ? 'Chưa ghi mục tiêu' : WITHHELD} />
        </Field>
        {canViewInjury && (
          <Field label="Ghi chú chấn thương">
            <Value value={released ? item.injuryNote : undefined} missing={released ? 'Chưa có ghi chú' : WITHHELD} />
          </Field>
        )}
        {canViewHealth && <Field label="Khai báo sức khỏe">{health}</Field>}
      </dl>
    </ManagementDialog>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className="mt-1.5 leading-6 text-text-primary">{children}</dd>
    </div>
  )
}

function Value({ value, missing }: { value?: string | null; missing: string }) {
  return value
    ? <span className="whitespace-pre-wrap break-words">{value}</span>
    : <span className="text-text-muted">{missing}</span>
}

function WarningIcon({ label }: { label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 24 24"
      className="size-4 shrink-0 fill-none stroke-status-warning stroke-2">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 2 21h20L12 3Zm0 7v5m0 3v.01" />
    </svg>
  )
}
