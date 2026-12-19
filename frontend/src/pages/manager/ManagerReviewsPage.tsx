import { DEFAULT_PAGE_SIZE, lastPage } from '@/features/management/managementQuery'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { ManagementHeading, TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Eye } from 'lucide-react'
import { ManagementPagination, ManagementTable, ManagementTableState } from '@/components/management/ManagementTable'
import {
  getManagerReviewsApi,
  listStaffClassesWithDetailsApi,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import type { BackendClassReviewDto } from '@/features/training/api/trainingApi'
import { formatDateTimeVn } from '@/utils/date'
import { Select } from '@/components/ui/Select'
import { ListToolbar } from '@/components/management/ListToolbar'
import { ToolbarField } from '@/components/management/ToolbarControls'
import { managementControl } from '@/components/management/managementPresentation'

/**
 * Screen: G18 · Quản lý xem danh sách đánh giá chi tiết theo lớp / HLV (UC48)
 * Wired directly to GET /api/reviews?classId=&coachId=&page=&pageSize= (MANAGER only).
 */
export function ManagerReviewsPage() {
  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [classIdFilter, setClassIdFilter] = useState('')
  const [coachIdFilter, setCoachIdFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [revision, setRevision] = useState(0)
  const [viewing, setViewing] = useState<BackendClassReviewDto | null>(null)

  const [reviews, setReviews] = useState<BackendClassReviewDto[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [avgClass, setAvgClass] = useState<number | null>(null)
  const [avgCoach, setAvgCoach] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void listStaffClassesWithDetailsApi(undefined, controller.signal)
        .then((list) => {
          if (!controller.signal.aborted) setClasses(list)
        })
        .catch(() => {
          // ignore
        })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const uniqueCoaches = useMemo(() => {
    const map = new Map<number, string>()
    for (const c of classes) {
      map.set(c.coachId, c.coachName)
    }
    return Array.from(map.entries())
  }, [classes])

  const loadReviews = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getManagerReviewsApi(
          {
            classId: classIdFilter || undefined,
            coachId: coachIdFilter || undefined,
            page,
            pageSize,
          },
          signal,
        )
        if (!signal?.aborted) {
          if (page > lastPage(res.totalCount, pageSize)) setPage(lastPage(res.totalCount, pageSize))
          setReviews(res.items ?? [])
          setTotalCount(res.totalCount)
          setAvgClass(res.averageClassRating)
          setAvgCoach(res.averageCoachRating)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách đánh giá.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [classIdFilter, coachIdFilter, page, pageSize],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadReviews(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadReviews, revision])

  const headers = ['Lớp học', 'Huấn luyện viên', 'Học viên', 'Sao lớp', 'Sao HLV', 'Thời gian', 'Nhận xét']

  return (
    <>
      <ManagementHeading title="Đánh Giá Lớp & HLV" />

      <div className="flex flex-col gap-[20px]">
        {/* Unified hairline telemetry strip */}
        {totalCount > 0 && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-border-default bg-bg-card backdrop-blur-md md:grid-cols-3 md:divide-x md:divide-y-0"
        >
          <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
            <span className="font-sans text-[12px] font-medium text-text-muted">
              Tổng lượt đánh giá
            </span>
            <p className="text-kpi font-bold tabular-nums text-text-primary">
              {totalCount}
            </p>
          </div>
          <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
            <span className="font-sans text-[12px] font-medium text-text-muted">
              Điểm TB lớp
            </span>
            <p className="text-kpi font-bold tabular-nums text-brand-orange">
              {avgClass == null ? '—' : `${avgClass.toFixed(1)}★`}
            </p>
          </div>
          <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
            <span className="font-sans text-[12px] font-medium text-text-muted">
              Điểm TB HLV
            </span>
            <p className="text-kpi font-bold tabular-nums text-text-primary">
              {avgCoach == null ? '—' : `${avgCoach.toFixed(1)}★`}
            </p>
          </div>
        </motion.section>
        )}

        <ListToolbar
          label="Lọc đánh giá" placeholder="" searchText="" onSearchText={() => undefined} noSearch instant
          onSubmit={() => undefined}
          isFiltered={Boolean(classIdFilter || coachIdFilter)} resultCount={isLoading || errorMsg ? undefined : totalCount}
          onClear={() => { setClassIdFilter(''); setCoachIdFilter(''); setPage(1) }}
        >
          <ToolbarField label="Lớp học">
            <Select aria-label="Lọc theo lớp" value={classIdFilter} className={managementControl}
              onChange={(e) => { setClassIdFilter(e.target.value); setPage(1) }}>
              <option value="">Tất cả lớp</option>
              {classes.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
            </Select>
          </ToolbarField>
          <ToolbarField label="Huấn luyện viên">
            <Select aria-label="Lọc theo HLV" value={coachIdFilter} className={managementControl}
              onChange={(e) => { setCoachIdFilter(e.target.value); setPage(1) }}>
              <option value="">Tất cả HLV</option>
              {uniqueCoaches.map(([id, name]) => <option key={id} value={String(id)}>{name}</option>)}
            </Select>
          </ToolbarField>
        </ListToolbar>

        <ManagementTable label="Danh sách đánh giá" headers={headers} busy={isLoading}
          footer={!isLoading && !errorMsg && <ManagementPagination page={page} pageSize={pageSize}
            totalCount={totalCount} onPage={setPage} onPageSize={(size) => {
              setPageSize(size)
              setPage(1)
            }} />}>
          {!isLoading && !errorMsg && reviews.length ? reviews.map((r) => (
            <tr key={r.id} className="border-t border-border-divider transition-colors hover:bg-white/[0.03]">
              <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">{r.className}</td>
              <td className="whitespace-nowrap px-4 py-3 text-text-secondary">{r.coachName}</td>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">
                {r.memberName}
              </td>
              <td className="whitespace-nowrap px-4 py-3 font-sans font-bold tabular-nums text-brand-orange">{r.classRating}★</td>
              <td className="whitespace-nowrap px-4 py-3 font-sans font-bold tabular-nums text-text-primary">{r.coachRating}★</td>
              <td className="whitespace-nowrap px-4 py-3 font-sans tabular-nums text-text-secondary">
                {formatDateTimeVn(r.createdAt)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                {r.comment ? (
                  <TableActionGroup>
                    <TableIconAction
                      label={`Xem nhận xét của ${r.memberName}`}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => setViewing(r)}
                    />
                  </TableActionGroup>
                ) : '—'}
              </td>
            </tr>
          )) : <ManagementTableState columns={headers.length}
            resource={isLoading ? { status: 'loading' } : errorMsg ? { status: 'error', message: errorMsg } : { status: 'ready', data: reviews }}
            empty="Chưa có đánh giá nào khớp bộ lọc hiện tại."
            unavailable="Danh sách đánh giá chưa khả dụng."
            onRetry={() => setRevision((value) => value + 1)} />}
        </ManagementTable>
      </div>
      {viewing && (
        <ManagementDialog
          size="compact"
          title="Nhận xét của học viên"
          description={`${viewing.className} · ${viewing.memberName}`}
          onClose={() => setViewing(null)}
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 font-sans text-[13px]">
            <div><dt className="text-text-muted">Huấn luyện viên</dt><dd className="text-text-primary">{viewing.coachName}</dd></div>
            <div><dt className="text-text-muted">Thời gian</dt><dd className="text-text-primary">{formatDateTimeVn(viewing.createdAt)}</dd></div>
            <div><dt className="text-text-muted">Sao lớp</dt><dd className="text-text-primary">{viewing.classRating}★</dd></div>
            <div><dt className="text-text-muted">Sao HLV</dt><dd className="text-text-primary">{viewing.coachRating}★</dd></div>
          </dl>
          <p className="mt-4 whitespace-pre-wrap break-words font-sans text-[14px] leading-relaxed text-text-primary">{viewing.comment}</p>
        </ManagementDialog>
      )}
    </>
  )
}
