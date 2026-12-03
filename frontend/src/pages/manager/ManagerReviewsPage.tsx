import { useCallback, useEffect, useMemo, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getManagerReviewsApi,
  listStaffClassesWithDetailsApi,
  type StaffClassDetailDto,
} from '@/features/training/api/staffTrainingApi'
import type { BackendClassReviewDto } from '@/features/training/api/trainingApi'
import { useAuth } from '@/hooks/useAuth'
import { DashboardLayout, type DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'
import { managerManagementNav } from '@/pages/manager/managerManagementNav'

export interface ManagerReviewsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: G18 · Quản lý xem danh sách đánh giá chi tiết theo lớp / HLV (UC48)
 * Wired directly to GET /api/reviews?classId=&coachId=&page=&pageSize= (MANAGER only).
 */
export function ManagerReviewsPage({ onNavigate, onLoggedOut }: ManagerReviewsPageProps) {
  const { session } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })

  const [classes, setClasses] = useState<StaffClassDetailDto[]>([])
  const [classIdFilter, setClassIdFilter] = useState('')
  const [coachIdFilter, setCoachIdFilter] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 20

  const [reviews, setReviews] = useState<BackendClassReviewDto[]>([])
  const [totalCount, setTotalCount] = useState(0)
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
          setReviews(res.items ?? [])
          setTotalCount(res.totalCount ?? 0)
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

  const avgClass =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.classRating, 0) / reviews.length).toFixed(1)
      : '—'
  const avgCoach =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.coachRating, 0) / reviews.length).toFixed(1)
      : '—'
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const navItems: DashboardNavItem[] = [
    ...managerManagementNav(ROUTES.MANAGER.REVIEWS, onNavigate),
    {
      id: 'reviews',
      label: 'Đánh giá lớp/HLV (G18)',
      active: true,
      onClick: () => onNavigate(ROUTES.MANAGER.REVIEWS),
    },
    {
      id: 'password',
      label: 'Đổi mật khẩu',
      onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
    },
  ]

  return (
    <DashboardLayout
      portalLabel="Cổng Quản lý"
      navItems={navItems}
      userFullName={session?.user.fullName ?? 'Quản lý'}
      userEmail={session?.user.email ?? ''}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      <div className="mb-[20px] flex flex-col gap-[6px] border-b border-border-default pb-[16px]">
        <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
          G18 · QUẢN LÝ ĐÁNH GIÁ CHI TIẾT (UC48)
        </p>
        <h1 className="font-display text-[28px] font-bold uppercase text-text-primary sm:text-[34px]">
          Đánh giá lớp học &amp; Huấn luyện viên
        </h1>
        <p className="max-w-[760px] font-sans text-[14px] text-text-secondary">
          Xem chi tiết điểm đánh giá sao, nhận xét và người chấm theo từng lớp hoặc huấn luyện viên (chỉ Quản lý được xem danh tính người chấm).
        </p>
      </div>

      <div className="flex flex-col gap-[20px]">
        {/* KPIs + Filters */}
        <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-3">
          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
            <p className="font-sans text-[12px] text-text-muted">Tổng lượt đánh giá</p>
            <p className="mt-[6px] font-display text-[30px] font-bold text-text-primary">
              {totalCount}
            </p>
          </div>
          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
            <p className="font-sans text-[12px] text-text-muted">Điểm TB lớp (trang hiện tại)</p>
            <p className="mt-[6px] font-display text-[30px] font-bold text-brand-orange">
              {avgClass}★
            </p>
          </div>
          <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
            <p className="font-sans text-[12px] text-text-muted">Điểm TB HLV (trang hiện tại)</p>
            <p className="mt-[6px] font-display text-[30px] font-bold text-emerald-400">
              {avgCoach}★
            </p>
          </div>
        </div>

        <section className="flex flex-wrap items-end gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Lọc theo lớp</span>
            <select
              value={classIdFilter}
              onChange={(e) => {
                setClassIdFilter(e.target.value)
                setPage(1)
              }}
              className="h-[38px] min-w-[220px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary"
            >
              <option value="">Tất cả lớp</option>
              {classes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Lọc theo HLV</span>
            <select
              value={coachIdFilter}
              onChange={(e) => {
                setCoachIdFilter(e.target.value)
                setPage(1)
              }}
              className="h-[38px] min-w-[200px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary"
            >
              <option value="">Tất cả HLV</option>
              {uniqueCoaches.map(([id, name]) => (
                <option key={id} value={String(id)}>
                  {name}
                </option>
              ))}
            </select>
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

        <section className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
          {isLoading ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-muted">
              Đang tải danh sách đánh giá...
            </p>
          ) : reviews.length === 0 ? (
            <p className="py-[24px] text-center font-sans text-[14px] text-text-muted">
              Chưa có đánh giá nào khớp bộ lọc hiện tại.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left font-sans text-[13px]">
                <thead>
                  <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                    <th className="py-[10px] pr-[12px]">Thời gian</th>
                    <th className="py-[10px] px-[10px]">Học viên đánh giá</th>
                    <th className="py-[10px] px-[10px]">Lớp / HLV</th>
                    <th className="py-[10px] px-[10px]">Sao lớp / HLV</th>
                    <th className="py-[10px] pl-[10px]">Nhận xét</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {reviews.map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap py-[12px] pr-[12px] font-mono text-[12px] text-text-secondary">
                        {new Date(r.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td className="py-[12px] px-[10px] font-medium text-text-primary">
                        {r.memberName}
                      </td>
                      <td className="py-[12px] px-[10px]">
                        <p className="font-medium text-text-primary">{r.className}</p>
                        <p className="text-[11px] text-text-muted">HLV {r.coachName}</p>
                      </td>
                      <td className="whitespace-nowrap py-[12px] px-[10px] font-semibold">
                        <span className="text-brand-orange">{r.classRating}★</span> /{' '}
                        <span className="text-emerald-400">{r.coachRating}★</span>
                      </td>
                      <td className="py-[12px] pl-[10px] text-text-secondary">
                        {r.comment || '(Không có nhận xét)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-[14px] flex justify-end gap-[10px] border-t border-border-default pt-[12px]">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="self-center font-sans text-[13px] text-text-secondary">
                Trang {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Trang sau
              </Button>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  )
}
