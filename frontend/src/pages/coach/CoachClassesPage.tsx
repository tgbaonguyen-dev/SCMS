import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementPagination, ManagementTable, ManagementTableState } from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { CatalogFilterBar } from '@/features/catalog/components/CatalogControls'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { listClasses } from '@/features/scheduling/api/classManagementApi'
import { formatWeekdays, shortTime, statusTone } from '@/features/scheduling/utils/classSchedule'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { formatDateVn } from '@/utils/date'
import { CLASS_STATUS_META, getEnumMeta } from '@/utils/enumLabels'

const columns = ['Lớp & khóa học', 'Vai trò của bạn', 'Lịch học', 'Phòng', 'Trạng thái', 'Thao tác']

/** Screen: C02 · Lớp của tôi (danh sách) | UC34 */
export function CoachClassesPage({ coachId, onNavigate, onLoggedOut }: {
  coachId: number
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  // The server's coach filter covers own classes and classes with a substitute session.
  const list = useCatalogList(listClasses, { status: '', coachId })

  return (
    <CoachPortalLayout activeNav="classes" title="Lớp của tôi"
      subtitle="Lớp bạn phụ trách và lớp có buổi bạn được phân công dạy thay."
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      <div className="flex flex-col gap-4">
        <CatalogFilterBar label="Tìm lớp" placeholder="Tìm theo tên lớp hoặc khóa học…" searchText={list.searchText}
          onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear}>
          <select aria-label="Lọc theo trạng thái lớp" className={managementControl} value={list.query.status}
            onChange={(event) => list.setFilter({ status: event.target.value })}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(CLASS_STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
          </select>
        </CatalogFilterBar>
        <ManagementTable label="Danh sách lớp của tôi" headers={columns} busy={list.resource.status === 'loading'}
          footer={<ManagementPagination page={list.query.page} totalCount={list.data?.totalCount} onPage={list.setPage} />}>
          {list.data?.items.length ? list.data.items.map((item) => {
            const status = getEnumMeta(CLASS_STATUS_META, item.status)
            return (
              <tr key={item.id} className={managementRow}>
                <td className={managementCell}>
                  <span className="block max-w-[240px] break-words font-semibold text-text-primary">{item.name}</span>
                  <span className="block max-w-[240px] break-words text-xs text-text-muted">{item.sportName} · {item.courseName}</span>
                </td>
                <td className={`${managementCell} whitespace-nowrap`}>{item.coachId === coachId ? 'Phụ trách' : 'Dạy thay'}</td>
                <td className={managementCell}>
                  <span className="block whitespace-nowrap">{formatWeekdays(item.daysOfWeek)} · {shortTime(item.startTime)}–{shortTime(item.endTime)}</span>
                  <span className="block whitespace-nowrap text-xs text-text-muted">{formatDateVn(item.startDate)} – {formatDateVn(item.endDate)}</span>
                </td>
                <td className={managementCell}>{item.roomName}</td>
                <td className={managementCell}>
                  <StatusDot tone={statusTone(status)} textClassName="whitespace-nowrap text-text-secondary" label={status.label} />
                </td>
                <td className={managementCell}>
                  <Button variant="secondary" className="whitespace-nowrap px-3 py-2" aria-label={`Chi tiết lớp ${item.name}`}
                    onClick={() => onNavigate(`${ROUTES.COACH.CLASSES}/${item.id}`)}>
                    Chi tiết
                  </Button>
                </td>
              </tr>
            )
          }) : (
            <ManagementTableState columns={columns.length} resource={list.resource}
              unavailable="Danh sách lớp chưa khả dụng." onRetry={list.reload}
              empty={list.isFiltered ? 'Không có lớp phù hợp với bộ lọc.' : 'Bạn chưa được phân công lớp nào.'}
              onClear={list.isFiltered ? list.clear : undefined} />
          )}
        </ManagementTable>
      </div>
    </CoachPortalLayout>
  )
}
