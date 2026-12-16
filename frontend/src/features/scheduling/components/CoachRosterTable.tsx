import { PaginatedRows } from '@/components/management/PaginatedRows'
import { ManagementTable } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import type { ClassRosterItem } from '@/features/scheduling/types/classManagement.types'
import { formatGenderVn } from '@/utils/enumLabels'

const WITHHELD = 'Chưa được xem'

/**
 * Paid members of a class as a Coach may see them. A blank value never reads as "healthy":
 * withheld, not recorded and "no warning flag" are told apart.
 */
export function CoachRosterTable({ roster, permissionsKnown, canViewInjury, canViewHealth, onOpenProfile }: {
  roster: ClassRosterItem[]
  /** False while the account's permissions are unknown: health columns stay hidden. */
  permissionsKnown: boolean
  canViewInjury: boolean
  canViewHealth: boolean
  onOpenProfile?: (memberId: number) => void
}) {
  const headers = ['Học viên', 'Giới tính & tuổi', 'Mục tiêu tập luyện',
    ...(canViewInjury ? ['Ghi chú chấn thương'] : []),
    ...(canViewHealth ? ['Khai báo sức khỏe'] : []),
    ...(onOpenProfile ? ['Hồ sơ'] : [])]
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
      <PaginatedRows rows={roster}>
        {(pageRows) => (
          <ManagementTable label="Học viên đã thanh toán" headers={headers}>
            {roster.length ? pageRows.map((item) => {
              // The server sends the AI consent flag only when it releases this member's sensitive fields.
              const released = item.aiConsent != null
              const flagged = canViewHealth && item.hasHealthFlag === true
              return (
                <tr key={item.enrollmentId} className={managementRow}>
                  <td className={managementCell}>
                    <span className="flex items-center gap-1.5 font-semibold text-text-primary">
                      {item.memberName}
                      {flagged && <WarningIcon label={`Cảnh báo khai báo sức khỏe của ${item.memberName}`} />}
                    </span>
                    <span className="block text-xs text-text-muted">{item.memberCode}</span>
                  </td>
                  <td className={`${managementCell} whitespace-nowrap`}>
                    {formatGenderVn(item.gender)}{item.age != null ? ` · ${item.age} tuổi` : ''}
                  </td>
                  <td className={managementCell}>
                    <Value value={released ? item.trainingGoal : undefined} missing={released ? 'Chưa ghi mục tiêu' : WITHHELD} />
                  </td>
                  {canViewInjury && (
                    <td className={managementCell}>
                      <Value value={released ? item.injuryNote : undefined} missing={released ? 'Chưa có ghi chú' : WITHHELD} />
                    </td>
                  )}
                  {canViewHealth && (
                    <td className={`${managementCell} whitespace-nowrap`}>
                      {item.hasHealthFlag === true
                        ? <span className="font-medium text-status-warning">Có cảnh báo PAR-Q+</span>
                        : <span className="text-text-muted">{item.hasHealthFlag === false ? 'Không có cờ cảnh báo' : WITHHELD}</span>}
                    </td>
                  )}
                  {onOpenProfile && (
                    <td className={managementCell}>
                      <Button variant="secondary" className="whitespace-nowrap px-3 py-2"
                        aria-label={`Hồ sơ tập luyện của ${item.memberName}`} onClick={() => onOpenProfile(item.memberId)}>
                        Hồ sơ
                      </Button>
                    </td>
                  )}
                </tr>
              )
            }) : (
              <tr className={managementRow}><td colSpan={headers.length} className="px-4 py-8">Chưa có học viên đã thanh toán.</td></tr>
            )}
          </ManagementTable>
        )}
      </PaginatedRows>
      {roster.length > 0 && notes.map((note) => <p key={note} className="text-xs text-text-muted">{note}</p>)}
    </div>
  )
}

function Value({ value, missing }: { value?: string | null; missing: string }) {
  return value
    ? <span className="block min-w-[160px] max-w-[260px] break-words">{value}</span>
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
