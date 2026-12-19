import { Eye } from 'lucide-react'
import { StatusFilter } from '@/components/management/StatusFilter'
import { CLASS_LIST_LOCAL } from '@/features/catalog/sorting'
import { StatusDot } from '@/components/domain/StatusDot'
import { ManagementPagination, ManagementTable, ManagementTableState, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { CatalogFilterBar } from '@/features/catalog/components/CatalogControls'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { listClasses } from '@/features/scheduling/api/classManagementApi'
import { statusTone } from '@/features/scheduling/utils/classSchedule'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { formatDateVn } from '@/utils/date'
import { CLASS_STATUS_META, getEnumMeta } from '@/utils/enumLabels'

const columns = ['Lớp học', 'Khai giảng', 'Kết thúc', 'Phòng', 'Trạng thái', 'Thao tác']

/** Screen: C02 · Lớp của tôi (danh sách) | UC34 */
export function CoachClassesPage({ coachId, onNavigate, onLoggedOut }: {
  coachId: number
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  // The server's coach filter covers own classes and classes with a substitute session.
  const list = useCatalogList(listClasses, { status: '', seats: '', coachId }, CLASS_LIST_LOCAL)

  return (
    <CoachPortalLayout activeNav="classes" title="Lớp Phụ Trách"
      onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
      <div className="flex flex-col gap-4">
        <CatalogFilterBar label="Tìm lớp" placeholder="Tìm theo tên lớp hoặc khóa học…" searchText={list.searchText}
            onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort} instant>
<StatusFilter label="Chỗ trống" title="Chỗ trống" value={list.query.seats} onChange={(seats) => list.setFilter({ seats })}
            options={[{ value: 'OPEN', label: 'Còn chỗ' }, { value: 'FULL', label: 'Đã đầy' }]} />
<StatusFilter label="Lọc theo trạng thái lớp" value={list.query.status} onChange={(status) => list.setFilter({ status })}
            options={Object.entries(CLASS_STATUS_META).map(([value, meta]) => ({ value, label: meta.label }))} />
          </CatalogFilterBar>
        <ManagementTable label="Danh sách lớp của tôi" stickyActions headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={list.resource.status === 'loading'}
          footer={<ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />}>
          {list.data?.items.length ? list.data.items.map((item) => {
            const status = getEnumMeta(CLASS_STATUS_META, item.status)
            const isPrimary = item.coachId === coachId
            return (
              <tr key={item.id} className={managementRow}>
                <td className={managementCell}>
                  <div className="flex max-w-[260px] flex-wrap items-center gap-1.5">
                    <span className="break-words font-semibold text-text-primary">{item.name}</span>
                    {!isPrimary && (
                      <span className="inline-flex items-center rounded border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 text-xs font-medium text-text-secondary">
                        Dạy thay
                      </span>
                    )}
                  </div>
                </td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.startDate)}</td>
                <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.endDate)}</td>
                <td className={`${managementCell} whitespace-nowrap`}>{item.roomName}</td>
                <td className={`${managementCell} whitespace-nowrap`}>
                  <StatusDot tone={statusTone(status)} textClassName="whitespace-nowrap text-text-secondary" label={status.label} />
                </td>
                <td className={`${managementCell} text-right`}>
                  <TableActionGroup>
                    <TableIconAction label={`Chi tiết lớp ${item.name}`}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => onNavigate(`${ROUTES.COACH.CLASSES}/${item.id}`)} />
                  </TableActionGroup>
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
