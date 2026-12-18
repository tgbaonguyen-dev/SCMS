import { PaginatedRows } from '@/components/management/PaginatedRows'
import type { ReactNode } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementTable } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import type { ClassSession } from '@/features/scheduling/types/classManagement.types'
import { statusTone } from '@/features/scheduling/utils/classSchedule'
import { formatDateVn, formatTimeVn, formatWeekdayVn } from '@/utils/date'
import { getEnumMeta, SESSION_STATUS_META } from '@/utils/enumLabels'

/** Sessions of one class; `action` adds a column of per-session actions. */
export function ClassSessionsTable({ sessions, action }: {
  sessions: ClassSession[]
  action?: (session: ClassSession) => ReactNode
}) {
  const headers = ['Buổi', 'Loại buổi', 'Ngày', 'Bắt đầu', 'Kết thúc', 'Phòng', 'Huấn luyện viên', 'Trạng thái', 'Lý do hủy', ...(action ? ['Thao tác'] : [])]
  return (
    <PaginatedRows rows={sessions}
      searchText={(session) => `${session.seqNo} ${session.roomName} ${session.coachName}`} searchLabel="Tìm buổi học"
      sorts={[
        { key: 'seq', label: 'Buổi: tăng dần', compare: (a, b) => a.seqNo - b.seqNo || a.startsAt.localeCompare(b.startsAt) },
        { key: 'seq-desc', label: 'Buổi: giảm dần', compare: (a, b) => b.seqNo - a.seqNo || b.startsAt.localeCompare(a.startsAt) },
        { key: 'time-asc', label: 'Thời gian: cũ → mới', compare: (a, b) => a.startsAt.localeCompare(b.startsAt) },
        { key: 'time-desc', label: 'Thời gian: mới → cũ', compare: (a, b) => b.startsAt.localeCompare(a.startsAt) },
      ]} sortInHeaders>
      {(pageRows) => (
        <ManagementTable label="Buổi học của lớp" headers={headers} columnSorts={{
          Buổi: { asc: 'seq', desc: 'seq-desc' },
          Ngày: { asc: 'time-asc', desc: 'time-desc' },
        }}>
          {sessions.length ? pageRows.map((session) => {
            const status = getEnumMeta(SESSION_STATUS_META, session.status)
            return (
              <tr key={session.id} data-testid={`class-session-${session.id}`} className={managementRow}>
                <td className={`${managementCell} font-semibold text-text-primary`}>{session.seqNo}</td>
                <td className={`${managementCell} whitespace-nowrap`}>
                  {session.sessionType === 'MAKEUP' ? 'Học bù' : session.sessionType === 'EXTRA' ? 'Bổ sung' : 'Theo lịch'}
                </td>
                <td className={`${managementCell} whitespace-nowrap`}>{formatWeekdayVn(session.startsAt)} · {formatDateVn(session.startsAt)}</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatTimeVn(session.startsAt)}</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatTimeVn(session.endsAt)}</td>
                <td className={managementCell}>{session.roomName}</td>
                <td className={managementCell}>
                  {session.coachName}
                  {session.isSubstitute && <span className="ml-2 rounded border border-status-warning/40 px-1.5 py-0.5 text-xs text-status-warning">Dạy thay</span>}
                </td>
                <td className={managementCell}>
                  <StatusDot tone={statusTone(status)} textClassName="whitespace-nowrap text-text-secondary" label={status.label} />
                </td>
                <td className={`${managementCell} max-w-56 truncate`} title={session.cancelReason ?? undefined}>{session.cancelReason || '—'}</td>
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
