import { useCallback } from 'react'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { StatusFilter } from '@/components/management/StatusFilter'
import { CLASS_LIST_LOCAL } from '@/features/catalog/sorting'
import { Eye } from 'lucide-react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import {
  ManagementHeading,
  ManagementPagination,
  ManagementTable,
  ManagementTableState,
  TableActionGroup,
  TableIconAction,
} from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { listAll, listSports } from '@/features/catalog/api/catalogApi'
import { CatalogFilterBar } from '@/features/catalog/components/CatalogControls'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listActiveCoaches, listClasses } from '@/features/scheduling/api/classManagementApi'
import { statusTone } from '@/features/scheduling/utils/classSchedule'
import { formatDateVn } from '@/utils/date'
import { CLASS_STATUS_META, getEnumMeta } from '@/utils/enumLabels'
import { Select } from '@/components/ui/Select'

const columns = ['Lớp học', 'Huấn luyện viên', 'Khai giảng', 'Kết thúc', 'Sĩ số', 'Trạng thái', 'Thao tác']

export function ClassesManagePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const list = useCatalogList(listClasses, {
    status: '', seats: '', sportId: undefined as number | undefined, coachId: undefined as number | undefined,
  }, CLASS_LIST_LOCAL)
  const loadSports = useCallback((signal: AbortSignal) => listAll(listSports, signal), [])
  const sports = useManagementQuery(loadSports, { auxiliary: true })
  const coaches = useManagementQuery(listActiveCoaches, { auxiliary: true })
  const sportList = sports.resource.status === 'ready' ? sports.resource.data : undefined
  const coachList = coaches.resource.status === 'ready' ? coaches.resource.data : undefined
  const filterError = sports.resource.status === 'error' ? sports.resource.message
    : coaches.resource.status === 'error' ? coaches.resource.message : undefined

  return (
    <>
      <ManagementHeading title="Quản Lý Lớp Học"
        action={<Button onClick={() => onNavigate(ROUTES.MANAGER.CLASS_NEW)}>Tạo lớp mới</Button>} />
      <CatalogFilterBar label="Tìm lớp" placeholder="Tìm theo tên lớp hoặc khóa học…" searchText={list.searchText}
        onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear} isFiltered={list.isFiltered} resultCount={list.data?.totalCount} sort={list.toolbarSort} instant>
        <ToolbarField label="Môn">
<Select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
          onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
          <option value="">Tất cả môn</option>
          {sportList?.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
        </Select>
</ToolbarField>
        <ToolbarField label="Huấn luyện viên">
<Select aria-label="Lọc theo Huấn luyện viên" className={managementControl} value={list.query.coachId ?? ''}
          onChange={(event) => list.setFilter({ coachId: event.target.value ? Number(event.target.value) : undefined })}>
          <option value="">Tất cả Huấn luyện viên</option>
          {coachList?.map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
        </Select>
</ToolbarField>
<StatusFilter label="Chỗ trống" title="Chỗ trống" value={list.query.seats} onChange={(seats) => list.setFilter({ seats })}
            options={[{ value: 'OPEN', label: 'Còn chỗ' }, { value: 'FULL', label: 'Đã đầy' }]} />
<StatusFilter label="Lọc theo trạng thái lớp" value={list.query.status} onChange={(status) => list.setFilter({ status })}
            options={Object.entries(CLASS_STATUS_META).map(([value, meta]) => ({ value, label: meta.label }))} />
      </CatalogFilterBar>
      {filterError && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc" description={filterError}
          actionLabel="Thử lại" onAction={() => { sports.retry(); coaches.retry() }} />
      )}
      <ManagementTable label="Danh sách lớp học" stickyActions headers={columns} columnSorts={list.columnSorts} sort={list.tableSort} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} pageSize={list.query.pageSize} totalCount={list.data?.totalCount} onPage={list.setPage} onPageSize={list.setPageSize} />}>
        {list.data?.items.length ? list.data.items.map((item) => {
          const status = getEnumMeta(CLASS_STATUS_META, item.status)
          return (
            <tr key={item.id} className={managementRow}>
              <td className={`${managementCell} min-w-40 max-w-56 font-semibold text-text-primary`}>{item.name}</td>
              <td className={`${managementCell} whitespace-nowrap`}>{item.coachName}</td>
              <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.startDate)}</td>
              <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{formatDateVn(item.endDate)}</td>
              <td className={`${managementCell} whitespace-nowrap tabular-nums`}>{item.enrolledCount} / {item.maxStudents}</td>
              <td className={`${managementCell} whitespace-nowrap`}>
                <StatusDot tone={statusTone(status)} textClassName="whitespace-nowrap text-text-secondary" label={status.label} />
              </td>
              <td className={`${managementCell} whitespace-nowrap text-right`}>
                <TableActionGroup>
                  <TableIconAction
                    label={`Chi tiết lớp ${item.name}`}
                    aria-label={`Chi tiết lớp ${item.name}`}
                    icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => onNavigate(`${ROUTES.MANAGER.CLASSES}/${item.id}`)}
                  />
                </TableActionGroup>
              </td>
            </tr>
          )
        }) : (
          <ManagementTableState columns={columns.length} resource={list.resource}
            unavailable="Danh sách lớp chưa khả dụng." onRetry={list.reload}
            empty={list.isFiltered ? 'Không có lớp phù hợp với bộ lọc.' : 'Chưa có lớp học nào.'}
            onClear={list.isFiltered ? list.clear : undefined} />
        )}
      </ManagementTable>
    </>
  )
}
