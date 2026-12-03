import { useCallback, useEffect, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { getManagerDashboardApi } from '@/features/reporting/api/managerApi'
import type {
  ManagerDashboardDto,
  ManagerPendingActionItem,
} from '@/features/reporting/types/manager.types'

export interface ManagerDashboardPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

function getDefaultDateRange(): { fromDate: string; toDate: string } {
  const now = new Date()
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
  return {
    fromDate: firstDay.toISOString().slice(0, 10),
    toDate: now.toISOString().slice(0, 10),
  }
}

function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} đ`
}

function getActionTab(action: ManagerPendingActionItem): Record<string, string> {
  switch (action.type) {
    case 'PAYMENT_EXCEPTION':
      return { tab: 'revenue' }
    case 'LOW_ENROLLMENT':
    case 'MISSING_RESULT':
      return { tab: 'classes' }
    default:
      return { tab: 'members' }
  }
}

export function ManagerDashboardPage({ onNavigate }: ManagerDashboardPageProps) {
  const initialRange = getDefaultDateRange()
  const [fromDate, setFromDate] = useState(initialRange.fromDate)
  const [toDate, setToDate] = useState(initialRange.toDate)
  const [dashboard, setDashboard] = useState<ManagerDashboardDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadDashboard = useCallback(
    async (signal?: AbortSignal) => {
      if (fromDate > toDate) {
        setErrorMsg('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
        return
      }
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const data = await getManagerDashboardApi({ fromDate, toDate }, signal)
        if (!signal?.aborted) {
          setDashboard(data)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Không thể tải dữ liệu tổng quan lúc này.',
          )
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false)
        }
      }
    },
    [fromDate, toDate],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadDashboard(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadDashboard])

  return (
    <div className="flex flex-col gap-[24px]">
      <div className="flex flex-wrap items-end justify-between gap-[16px] border-b border-border-default pb-[20px]">
        <div className="flex flex-col gap-[6px]">
          <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
            G01 · TỔNG QUAN QUẢN LÝ (UC39)
          </p>
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.15] text-text-primary sm:text-[34px]">
            Dashboard vận hành trung tâm
          </h1>
          <p className="max-w-[760px] font-sans text-[14px] leading-[1.55] text-text-secondary">
            Theo dõi nhanh chỉ số thành viên, doanh thu, tỷ lệ lấp đầy lớp học, các mục cần xử lý ngoại lệ và cảnh báo lớp thiếu sĩ số.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-end gap-[10px]">
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Từ ngày</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-[38px] rounded-[6px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
            <span>Đến ngày</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-[38px] rounded-[6px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            isLoading={isLoading}
            loadingText="Đang tải..."
            onClick={() => {
              void loadDashboard()
            }}
          >
            Làm mới
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(ROUTES.MANAGER.REPORTS)}
          >
            Xem báo cáo chi tiết (G15)
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-[24px]">
        {errorMsg && (
          <InlineBanner variant="error" title="Không thể tải dashboard" description={errorMsg} />
        )}

        {/* 4 KPI Group Cards */}
        <section className="grid grid-cols-1 gap-[16px] md:grid-cols-2 xl:grid-cols-4">
          <div className="flex flex-col justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <div className="flex items-center justify-between">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.5px] text-text-muted">
                Thành viên mới
              </span>
              <span className="rounded-full bg-brand-orange/15 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-brand-orange">
                Kỳ lọc
              </span>
            </div>
            <div>
              <p className="font-display text-[34px] font-bold leading-none text-text-primary">
                {dashboard ? dashboard.newMembersThisMonth : '—'}
              </p>
              <p className="mt-[8px] font-sans text-[13px] text-text-secondary">
                Gói hiệu lực:{' '}
                <strong className="text-text-primary">
                  {dashboard ? dashboard.activeMemberships : '—'}
                </strong>{' '}
                · Sắp hết hạn 7 ngày:{' '}
                <strong className="text-amber-400">
                  {dashboard ? dashboard.expiringMemberships7Days : '—'}
                </strong>
              </p>
            </div>
            <div className="border-t border-border-default pt-[10px] font-sans text-[12px] text-text-muted">
              Check-in hôm nay:{' '}
              <span className="font-semibold text-text-primary">
                {dashboard ? dashboard.todayCheckIns : '—'} lượt
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <div className="flex items-center justify-between">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.5px] text-text-muted">
                Doanh thu thuần
              </span>
              <span className="rounded-full bg-emerald-500/15 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-emerald-400">
                Tháng này
              </span>
            </div>
            <div>
              <p className="font-display text-[28px] font-bold leading-tight text-text-primary">
                {dashboard ? formatVnd(dashboard.monthRevenueVnd) : '—'}
              </p>
              <p className="mt-[8px] font-sans text-[13px] text-text-secondary">
                Hôm nay:{' '}
                <strong className="text-emerald-400">
                  {dashboard ? formatVnd(dashboard.todayRevenueVnd) : '—'}
                </strong>
              </p>
            </div>
            <div className="border-t border-border-default pt-[10px] font-sans text-[12px] text-text-muted">
              Đơn ngoại lệ cần xử lý:{' '}
              <span className="font-semibold text-rose-400">
                {dashboard ? dashboard.anomalyOrdersCount : '—'} đơn
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <div className="flex items-center justify-between">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.5px] text-text-muted">
                Tỷ lệ lấp đầy lớp
              </span>
              <span className="rounded-full bg-sky-500/15 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-sky-400">
                Trung bình
              </span>
            </div>
            <div>
              <p className="font-display text-[34px] font-bold leading-none text-text-primary">
                {dashboard ? `${dashboard.avgClassFillRatePct.toFixed(1)}%` : '—'}
              </p>
              <div className="mt-[10px] h-[6px] w-full overflow-hidden rounded-full bg-bg-elevated">
                <div
                  className="h-full rounded-full bg-brand-orange transition-all"
                  style={{ width: `${Math.min(100, dashboard?.avgClassFillRatePct ?? 0)}%` }}
                />
              </div>
            </div>
            <div className="border-t border-border-default pt-[10px] font-sans text-[12px] text-text-muted">
              Lớp đang mở / diễn ra:{' '}
              <span className="font-semibold text-text-primary">
                {dashboard ? dashboard.openOrRunningClasses : '—'} lớp
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
            <div className="flex items-center justify-between">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.5px] text-text-muted">
                Tỷ lệ điểm danh
              </span>
              <span className="rounded-full bg-violet-500/15 px-[8px] py-[2px] font-sans text-[11px] font-semibold text-violet-300">
                30 ngày
              </span>
            </div>
            <div>
              <p className="font-display text-[34px] font-bold leading-none text-text-primary">
                {dashboard ? `${dashboard.avgAttendanceRate30DaysPct.toFixed(1)}%` : '—'}
              </p>
              <div className="mt-[10px] h-[6px] w-full overflow-hidden rounded-full bg-bg-elevated">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{ width: `${Math.min(100, dashboard?.avgAttendanceRate30DaysPct ?? 0)}%` }}
                />
              </div>
            </div>
            <div className="border-t border-border-default pt-[10px] font-sans text-[12px] text-text-muted">
              Mục cần xử lý:{' '}
              <span className="font-semibold text-amber-400">
                {dashboard
                  ? dashboard.pendingActions.reduce((acc, item) => acc + item.count, 0)
                  : '—'}{' '}
                mục
              </span>
            </div>
          </div>
        </section>

        {/* Pending Actions + Low Enrollment Alerts */}
        <div className="grid grid-cols-1 gap-[20px] xl:grid-cols-12">
          {/* Pending Actions */}
          <section className="flex flex-col gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[20px] xl:col-span-5">
            <div className="flex items-center justify-between border-b border-border-default pb-[12px]">
              <div>
                <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                  Mục cần xử lý
                </h2>
                <p className="font-sans text-[12px] text-text-muted">
                  Liên kết nhanh đến báo cáo và danh mục xử lý tương ứng
                </p>
              </div>
            </div>

            {!dashboard || dashboard.pendingActions.length === 0 ? (
              <p className="py-[20px] text-center font-sans text-[13px] text-text-muted">
                Hiện không có mục nào cần xử lý gấp.
              </p>
            ) : (
              <ul className="flex flex-col gap-[10px]">
                {dashboard.pendingActions.map((item) => {
                  const badgeTone =
                    item.severity === 'danger'
                      ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                      : item.severity === 'warning'
                        ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        : 'bg-sky-500/15 text-sky-300 border-sky-500/30'

                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[14px]"
                    >
                      <div className="flex flex-col gap-[4px]">
                        <span className="font-sans text-[14px] font-medium text-text-primary">
                          {item.title}
                        </span>
                        <span
                          className={`inline-flex w-fit items-center rounded-full border px-[8px] py-[2px] font-sans text-[11px] font-semibold ${badgeTone}`}
                        >
                          {item.count} mục chờ xử lý
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => onNavigate(item.targetRoute, getActionTab(item))}
                      >
                        Xử lý nhanh
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="mt-auto grid grid-cols-2 gap-[10px] border-t border-border-default pt-[14px]">
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.MANAGER.AUDIT_LOGS)}
              >
                Nhật ký thao tác (G16)
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.MANAGER.SETTINGS)}
              >
                Cấu hình hệ thống (G17)
              </Button>
            </div>
          </section>

          {/* Low Enrollment Alerts */}
          <section className="flex flex-col gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[20px] xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-border-default pb-[12px]">
              <div>
                <h2 className="font-display text-[20px] font-bold uppercase text-text-primary">
                  Cảnh báo lớp thiếu sĩ số (FR-2.22)
                </h2>
                <p className="font-sans text-[12px] text-text-muted">
                  Các lớp sắp khai giảng nhưng chưa đạt sĩ số tối thiểu
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={() => onNavigate(ROUTES.MANAGER.REPORTS, { tab: 'classes' })}
              >
                Mở báo cáo lớp
              </Button>
            </div>

            {!dashboard || dashboard.lowEnrollmentAlerts.length === 0 ? (
              <p className="py-[20px] text-center font-sans text-[13px] text-text-muted">
                Tất cả lớp sắp khai giảng đều đạt sĩ số tối thiểu.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase tracking-[0.5px] text-text-muted">
                      <th className="py-[10px] pr-[12px]">Lớp học</th>
                      <th className="py-[10px] px-[10px]">HLV</th>
                      <th className="py-[10px] px-[10px]">Sĩ số</th>
                      <th className="py-[10px] px-[10px]">Khai giảng</th>
                      <th className="py-[10px] pl-[10px] text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {dashboard.lowEnrollmentAlerts.map((alert) => (
                      <tr key={alert.classId} className="hover:bg-bg-elevated/60">
                        <td className="py-[12px] pr-[12px]">
                          <p className="font-medium text-text-primary">{alert.className}</p>
                          <p className="text-[12px] text-text-muted">{alert.sportName}</p>
                        </td>
                        <td className="py-[12px] px-[10px] text-text-secondary">
                          {alert.coachName}
                        </td>
                        <td className="py-[12px] px-[10px]">
                          <span className="font-semibold text-amber-400">
                            {alert.enrolledCount}/{alert.minStudents} tối thiểu
                          </span>
                          <p className="text-[11px] text-text-muted">Tối đa {alert.maxStudents}</p>
                        </td>
                        <td className="py-[12px] px-[10px]">
                          <p className="text-text-primary">{alert.startDate}</p>
                          <p className="text-[11px] text-rose-400">
                            Còn {alert.hoursUntilStart} giờ
                          </p>
                        </td>
                        <td className="py-[12px] pl-[10px] text-right">
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => onNavigate(ROUTES.MANAGER.REPORTS, { tab: 'classes' })}
                          >
                            Kiểm tra lớp
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
