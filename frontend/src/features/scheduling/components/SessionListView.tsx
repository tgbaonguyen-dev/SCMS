import { Eye } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementTable, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { PaginatedRows, type RowSort } from '@/components/management/PaginatedRows'
import { dateSort, textSort } from '@/features/catalog/sorting'
import type { CalendarSession } from '@/features/scheduling/types/classManagement.types'
import { formatTimeRange, statusTone } from '@/features/scheduling/utils/classSchedule'
import { formatDateVn } from '@/utils/date'
import { SESSION_STATUS_META, getEnumMeta } from '@/utils/enumLabels'

const SESSION_SORTS: readonly RowSort<CalendarSession>[] = [
  dateSort<CalendarSession>('time-asc', 'Giờ học: sớm → muộn', (session) => session.startsAt, 'asc'),
  dateSort<CalendarSession>('time-desc', 'Giờ học: muộn → sớm', (session) => session.startsAt, 'desc'),
  textSort<CalendarSession>('class-asc', 'Tên lớp A → Z', (session) => session.className),
  textSort<CalendarSession>('class-desc', 'Tên lớp Z → A', (session) => session.className, 'desc'),
  textSort<CalendarSession>('room-asc', 'Phòng A → Z', (session) => session.roomName),
  textSort<CalendarSession>('room-desc', 'Phòng Z → A', (session) => session.roomName, 'desc'),
  textSort<CalendarSession>('coach-asc', 'Huấn luyện viên A → Z', (session) => session.coachName),
  textSort<CalendarSession>('coach-desc', 'Huấn luyện viên Z → A', (session) => session.coachName, 'desc'),
]
const SESSION_COLUMN_SORTS = {
  Ngày: { asc: 'time-asc', desc: 'time-desc' },
  Giờ: { asc: 'time-asc', desc: 'time-desc' },
  Lớp: { asc: 'class-asc', desc: 'class-desc' },
  Phòng: { asc: 'room-asc', desc: 'room-desc' },
  'Huấn luyện viên': { asc: 'coach-asc', desc: 'coach-desc' },
}

/** The sessions of the period on screen as a searchable, sortable table, shared by the Manager and Coach calendars. */
export function SessionListView({ sessions, onSelect, resetKey }: {
  sessions: readonly CalendarSession[]
  onSelect: (session: CalendarSession) => void
  resetKey?: string | number
}) {
  return (
    <PaginatedRows rows={sessions} resetKey={resetKey} sorts={SESSION_SORTS} sortInHeaders
      searchText={(session) => `${session.className} ${session.sportName} ${session.roomName} ${session.coachName} ${formatDateVn(session.startsAt)}`}
      searchLabel="Tìm buổi học" searchPlaceholder="Tên lớp, môn, phòng hoặc huấn luyện viên">
      {(pageRows) => (
        <ManagementTable label="Danh sách buổi học" columnSorts={SESSION_COLUMN_SORTS}
          headers={['Ngày', 'Giờ', 'Lớp', 'Môn', 'Phòng', 'Huấn luyện viên', 'Trạng thái', { label: 'Thao tác', align: 'right' }]}>
          {pageRows.length ? pageRows.map((session) => {
            const meta = getEnumMeta(SESSION_STATUS_META, session.status)
            return (
              <tr key={session.id} className={managementRow}>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(session.startsAt)}</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatTimeRange(session.startsAt, session.endsAt)}</td>
                <td className={`${managementCell} font-semibold text-text-primary`}>{session.className}</td>
                <td className={managementCell}>{session.sportName}</td>
                <td className={managementCell}>{session.roomName}</td>
                <td className={managementCell}>
                  {session.coachName}{session.isSubstitute ? ' (dạy thay)' : ''}
                </td>
                <td className={`${managementCell} whitespace-nowrap`}>
                  <StatusDot tone={statusTone(meta)} label={meta.label} textClassName="text-text-secondary" />
                </td>
                <td className={`${managementCell} text-right`}>
                  <TableActionGroup>
                    <TableIconAction label={`Xem buổi ${session.className} ngày ${formatDateVn(session.startsAt)}`}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />} onClick={() => onSelect(session)} />
                  </TableActionGroup>
                </td>
              </tr>
            )
          }) : (
            <tr><td className={`${managementCell} text-center text-text-muted`} colSpan={8}>Không có buổi học nào khớp với tìm kiếm.</td></tr>
          )}
        </ManagementTable>
      )}
    </PaginatedRows>
  )
}
