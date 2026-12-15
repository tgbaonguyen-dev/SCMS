import { PaginatedRows } from '@/components/management/PaginatedRows'
import type { ReactNode } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementTable } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import type { ClassSession } from '@/features/scheduling/types/classManagement.types'
import { formatSessionSlot, statusTone } from '@/features/scheduling/utils/classSchedule'
import { getEnumMeta, SESSION_STATUS_META } from '@/utils/enumLabels'

/** Sessions of one class; `action` adds a column of per-session actions. */
export function ClassSessionsTable({ sessions, action }: {
  sessions: ClassSession[]
  action?: (session: ClassSession) => ReactNode
}) {
  const headers = ['Buổi', 'Thời gian', 'Phòng', 'Huấn luyện viên', 'Trạng thái', ...(action ? ['Thao tác'] : [])]
  return (
    <PaginatedRows rows={sessions}>
      {(pageRows) => (
        <ManagementTable label="Buổi học của lớp" headers={headers}>
          {sessions.length ? pageRows.map((session) => {
            const status = getEnumMeta(SESSION_STATUS_META, session.status)
            return (
              <tr key={session.id} data-testid={`class-session-${session.id}`} className={managementRow}>
                <td className={`${managementCell} font-semibold text-text-primary`}>
                  {session.seqNo}
                  {session.sessionType === 'MAKEUP' && <span className="block text-xs font-normal">Học bù</span>}
                  {session.sessionType === 'EXTRA' && <span className="block text-xs font-normal">Bổ sung</span>}
                </td>
                <td className={`${managementCell} whitespace-nowrap`}>{formatSessionSlot(session.startsAt, session.endsAt)}</td>
                <td className={managementCell}>{session.roomName}</td>
                <td className={managementCell}>
                  {session.coachName}
                  {session.isSubstitute && <span className="block text-xs text-status-warning">Dạy thay</span>}
                </td>
                <td className={managementCell}>
                  <StatusDot tone={statusTone(status)} textClassName="whitespace-nowrap text-text-secondary" label={status.label} />
                  {session.cancelReason && <span className="block max-w-[220px] break-words text-xs text-text-muted">{session.cancelReason}</span>}
                </td>
                {action && <td className={managementCell}>{action(session)}</td>}
              </tr>
            )
          }) : (
            <tr className={managementRow}><td colSpan={headers.length} className="px-4 py-8">Lớp chưa có buổi học.</td></tr>
          )}
        </ManagementTable>
      )}
    </PaginatedRows>
  )
}
