import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementHeading } from '@/components/management/ManagementTable'
import { Button } from '@/components/ui/Button'
import { TableCardSkeleton } from '@/components/ui/Skeleton'
import {
  getManagerReviewsApi,
  listStaffClassesWithDetailsApi,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import type { BackendClassReviewDto } from '@/features/training/api/trainingApi'
import { formatDateTimeVn } from '@/utils/date'
import { Select } from '@/components/ui/Select'

/**
 * Screen: G18 · Quản lý xem danh sách đánh giá chi tiết theo lớp / HLV (UC48)
 * Wired directly to GET /api/reviews?classId=&coachId=&page=&pageSize= (MANAGER only).
 */
export function ManagerReviewsPage() {
  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [classIdFilter, setClassIdFilter] = useState('')
  const [coachIdFilter, setCoachIdFilter] = useState('')
  const [page, setPage] = useState(1)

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
            pageSize: MANAGEMENT_PAGE_SIZE,
          },
          signal,
        )
        if (!signal?.aborted) {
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
    [classIdFilter, coachIdFilter, page],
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
  }, [loadReviews])

  const totalPages = Math.max(1, Math.ceil(totalCount / MANAGEMENT_PAGE_SIZE))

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
            className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-3 md:divide-x md:divide-y-0"
          >
            <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Tổng lượt đánh giá
              </span>
              <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                {totalCount}
              </p>
            </div>
            <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Điểm TB lớp
              </span>
              <p className="font-display text-[30px] font-bold leading-none tabular-nums text-brand-orange">
                {avgClass == null ? '—' : `${avgClass.toFixed(1)}★`}
              </p>
            </div>
            <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Điểm TB HLV
              </span>
              <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                {avgCoach == null ? '—' : `${avgCoach.toFixed(1)}★`}
              </p>
            </div>
          </motion.section>
        )}

        <section className="flex flex-wrap items-end gap-[12px] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Lọc theo lớp</span>
            <Select
              value={classIdFilter}
              onChange={(e) => {
                setClassIdFilter(e.target.value)
                setPage(1)
              }}
              className="h-[38px] min-w-[220px] rounded-[6px] border border-white/[0.1] bg-[#0a0a0d] px-[10px] font-sans text-[13px] text-text-primary"
            >
              <option value="">Tất cả lớp</option>
              {classes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>

          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Lọc theo HLV</span>
            <Select
              value={coachIdFilter}
              onChange={(e) => {
                setCoachIdFilter(e.target.value)
                setPage(1)
              }}
              className="h-[38px] min-w-[200px] rounded-[6px] border border-white/[0.1] bg-[#0a0a0d] px-[10px] font-sans text-[13px] text-text-primary"
            >
              <option value="">Tất cả HLV</option>
              {uniqueCoaches.map(([id, name]) => (
                <option key={id} value={String(id)}>
                  {name}
                </option>
              ))}
            </Select>
          </label>

          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setClassIdFilter('')
              setCoachIdFilter('')
              setPage(1)
            }}
          >
            Xóa bộ lọc
          </Button>
        </section>

        {errorMsg && <InlineBanner variant="error" title="Lỗi tải đánh giá" description={errorMsg} />}

        {isLoading ? (
          <TableCardSkeleton columns={5} rows={5} label="Đang tải danh sách đánh giá..." />
        ) : (
        <section className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
          {reviews.length === 0 ? (
            <p className="py-10 text-center font-sans text-[13px] text-text-muted">
              Chưa có đánh giá nào khớp bộ lọc hiện tại.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead className="border-b border-white/[0.08] bg-white/[0.03] text-[12px] font-medium text-text-muted">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Lớp / HLV</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Sao lớp / HLV</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Thời gian</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Nhận xét</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {reviews.map((r) => (
                    <tr key={r.id} className="transition-colors hover:bg-white/[0.03]">
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-medium text-text-primary">{r.className}</p>
                        <p className="text-[11px] text-text-muted">HLV {r.coachName}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">
                        {r.memberName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-display text-[14px] font-bold tabular-nums">
                        <span className="text-brand-orange">{r.classRating}★</span>{' '}
                        <span className="font-sans text-[12px] font-normal text-text-muted">/</span>{' '}
                        <span className="text-text-primary">{r.coachRating}★</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] tabular-nums text-text-secondary">
                        {formatDateTimeVn(r.createdAt)}
                      </td>
                      <td className="min-w-[200px] max-w-[360px] break-words px-4 py-3 leading-[1.5] text-text-secondary">
                        {r.comment || '(Không có nhận xét)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex justify-end gap-[10px] border-t border-white/[0.07] bg-white/[0.02] px-4 py-3">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="self-center whitespace-nowrap font-sans text-[13px] tabular-nums text-text-secondary">
                Trang {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                data-testid="reviews-next"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Trang sau
              </Button>
            </div>
          )}
        </section>
        )}
      </div>
    </>
  )
}
