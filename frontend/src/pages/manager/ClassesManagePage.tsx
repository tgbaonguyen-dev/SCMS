import { useCallback } from 'react'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementHeading, ManagementPagination, ManagementTable, ManagementTableState } from '@/components/management/ManagementTable'
import { managementCell, managementControl, managementRow } from '@/components/management/managementPresentation'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { listAll, listSports } from '@/features/catalog/api/catalogApi'
import { CatalogFilterBar } from '@/features/catalog/components/CatalogControls'
import { useCatalogList } from '@/features/catalog/hooks/useCatalogList'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { listActiveCoaches, listClasses } from '@/features/scheduling/api/classManagementApi'
import { formatWeekdays, shortTime, statusTone } from '@/features/scheduling/utils/classSchedule'
import { formatVnd } from '@/utils/currency'
import { formatDateVn } from '@/utils/date'
import { CLASS_STATUS_META, getEnumMeta } from '@/utils/enumLabels'

const columns = ['Lớp & khóa học', 'Huấn luyện viên & phòng', 'Lịch học', 'Đã giữ chỗ', 'Trạng thái', 'Thao tác']

export function ClassesManagePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const list = useCatalogList(listClasses, {
    status: '', sportId: undefined as number | undefined, coachId: undefined as number | undefined,
  })
  const loadSports = useCallback((signal: AbortSignal) => listAll(listSports, signal), [])
  const sports = useManagementQuery(loadSports, { auxiliary: true })
  const coaches = useManagementQuery(listActiveCoaches, { auxiliary: true })
  const sportList = sports.resource.status === 'ready' ? sports.resource.data : undefined
  const coachList = coaches.resource.status === 'ready' ? coaches.resource.data : undefined
  const filterError = sports.resource.status === 'error' ? sports.resource.message
    : coaches.resource.status === 'error' ? coaches.resource.message : undefined

  return (
    <>
      <ManagementHeading title="Quản lý lớp học"
        description="Theo dõi sĩ số, mở đăng ký, tăng sức chứa, đổi Huấn luyện viên và hủy lớp."
        action={<Button onClick={() => onNavigate(ROUTES.MANAGER.CLASS_NEW)}>Tạo lớp mới</Button>} />
      <CatalogFilterBar label="Tìm lớp" placeholder="Tìm theo tên lớp hoặc khóa học…" searchText={list.searchText}
        onSearchText={list.setSearchText} onSubmit={list.submitSearch} onClear={list.clear}>
        <select aria-label="Lọc theo môn" className={managementControl} value={list.query.sportId ?? ''}
          onChange={(event) => list.setFilter({ sportId: event.target.value ? Number(event.target.value) : undefined })}>
          <option value="">Tất cả môn</option>
          {sportList?.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
        </select>
        <select aria-label="Lọc theo Huấn luyện viên" className={managementControl} value={list.query.coachId ?? ''}
          onChange={(event) => list.setFilter({ coachId: event.target.value ? Number(event.target.value) : undefined })}>
          <option value="">Tất cả Huấn luyện viên</option>
          {coachList?.map((coach) => <option key={coach.id} value={coach.id}>{coach.fullName}</option>)}
        </select>
        <select aria-label="Lọc theo trạng thái lớp" className={managementControl} value={list.query.status}
          onChange={(event) => list.setFilter({ status: event.target.value })}>
          <option value="">Tất cả trạng thái</option>
          {Object.entries(CLASS_STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
        </select>
      </CatalogFilterBar>
      {filterError && (
        <InlineBanner variant="warning" title="Chưa tải được bộ lọc" description={filterError}
          actionLabel="Thử lại" onAction={() => { sports.retry(); coaches.retry() }} />
      )}
      <ManagementTable label="Danh sách lớp học" headers={columns} busy={list.resource.status === 'loading'}
        footer={<ManagementPagination page={list.query.page} totalCount={list.data?.totalCount} onPage={list.setPage} />}>
        {list.data?.items.length ? list.data.items.map((item) => {
          const status = getEnumMeta(CLASS_STATUS_META, item.status)
          return (
            <tr key={item.id} className={managementRow}>
              <td className={managementCell}>
                <span className="block max-w-[220px] break-words font-semibold text-text-primary">{item.name}</span>
                <span className="block max-w-[220px] break-words text-xs text-text-muted">{item.sportName} · {item.courseName}</span>
              </td>
              <td className={managementCell}>
                <span className="block max-w-[180px] break-words">{item.coachName}</span>
                <span className="block max-w-[180px] break-words text-xs text-text-muted">{item.roomName}</span>
              </td>
              <td className={managementCell}>
                <span className="block whitespace-nowrap">{formatWeekdays(item.daysOfWeek)} · {shortTime(item.startTime)}–{shortTime(item.endTime)}</span>
                <span className="block whitespace-nowrap text-xs text-text-muted">Khai giảng {formatDateVn(item.startDate)}</span>
              </td>
              <td className={managementCell}>
                <span className="block whitespace-nowrap">{item.enrolledCount} / {item.maxStudents}</span>
                <span className="block whitespace-nowrap text-xs text-text-muted">{formatVnd(item.price)}</span>
              </td>
              <td className={managementCell}>
                <StatusDot tone={statusTone(status)} textClassName="whitespace-nowrap text-text-secondary" label={status.label} />
              </td>
              <td className={managementCell}>
                <Button variant="secondary" className="whitespace-nowrap px-3 py-2" aria-label={`Chi tiết lớp ${item.name}`}
                  onClick={() => onNavigate(`${ROUTES.MANAGER.CLASSES}/${item.id}`)}>
                  Chi tiết
                </Button>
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
