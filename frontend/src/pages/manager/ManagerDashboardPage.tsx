import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, BarChart3, RefreshCw } from 'lucide-react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber, AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { KpiGridSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getClassesReportApi,
  getManagerDashboardApi,
  getMembersReportApi,
  getRevenueReportApi,
} from '@/features/reporting/api/managerApi'
import {
  ClassOccupancyChart,
  RevenueActivityChart,
  RevenueMixDonut,
} from '@/features/reporting/components/ManagerAnalyticsCharts'
import type {
  ClassesReportDto,
  ManagerDashboardDto,
  ManagerPendingActionItem,
  MembersReportDto,
  RevenueReportDto,
} from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { formatVnd } from '@/utils/currency'

export interface ManagerDashboardPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

type RangeDays = 7 | 14 | 30

function getVnIsoDateOffset(offsetDays: number): string {
  const now = new Date()
  const vnToday = new Date(
    `${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })}T00:00:00Z`,
  )
  vnToday.setUTCDate(vnToday.getUTCDate() + offsetDays)
  return vnToday.toISOString().slice(0, 10)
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

export function ManagerDashboardPage({ onNavigate, onLoggedOut }: ManagerDashboardPageProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(30)
  const [chartMode, setChartMode] = useState<'revenue' | 'activity'>('revenue')
  const [dashboard, setDashboard] = useState<ManagerDashboardDto | null>(null)
  const [revenueReport, setRevenueReport] = useState<RevenueReportDto | null>(null)
  const [membersReport, setMembersReport] = useState<MembersReportDto | null>(null)
  const [classesReport, setClassesReport] = useState<ClassesReportDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { fromDate, toDate } = useMemo(
    () => ({
      fromDate: getVnIsoDateOffset(-(rangeDays - 1)),
      toDate: getVnIsoDateOffset(0),
    }),
    [rangeDays],
  )

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const [dashRes, revRes, memRes, clsRes] = await Promise.allSettled([
          getManagerDashboardApi(signal),
          getRevenueReportApi({ fromDate, toDate, groupBy: 'day' }, signal),
          getMembersReportApi({ fromDate, toDate }, signal),
          getClassesReportApi({ fromDate, toDate }, signal),
        ])

        if (signal?.aborted) return

        if (dashRes.status === 'fulfilled') {
          setDashboard(dashRes.value)
        } else {
          setErrorMsg(
            dashRes.reason instanceof Error
              ? dashRes.reason.message
              : 'Không thể tải dữ liệu tổng quan lúc này.',
          )
        }

        if (revRes.status === 'fulfilled') setRevenueReport(revRes.value)
        if (memRes.status === 'fulfilled') setMembersReport(memRes.value)
        if (clsRes.status === 'fulfilled') setClassesReport(clsRes.value)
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
      void loadAll(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadAll])

  const lowEnrollmentCount = classesReport?.lowEnrollmentCount ?? 0
  const expiringMembers = membersReport?.expiringMemberships.slice(0, 4) ?? []

  return (
    <ManagerPortalLayout
      activeNav="home"
      title="Tổng Quan"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-[10px]">
          <div
            role="group"
            aria-label="Khoảng thời gian thống kê"
            className="inline-flex rounded-[4px] border border-white/[0.09] bg-[#0a0a0d] p-[3px]"
          >
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`cursor-pointer rounded-[3px] px-2.5 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
                  rangeDays === days
                    ? 'bg-brand-orange text-[#09090b]'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {days} ngày
              </button>
            ))}
          </div>

          <Button
            type="button"
            variant="secondary"
            isLoading={isLoading}
            loadingText="Đang tải..."
            onClick={() => {
              void loadAll()
            }}
          >
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Làm mới</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(ROUTES.MANAGER.REPORTS)}
          >
            <BarChart3 aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Báo cáo chi tiết</span>
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-[20px]">
        {errorMsg && (
          <InlineBanner variant="error" title="Không thể tải dashboard" description={errorMsg} />
        )}

        {isLoading && !dashboard ? (
          <div className="flex flex-col gap-[20px]">
            <KpiGridSkeleton count={4} />
            <TableCardSkeleton columns={5} rows={4} label="Đang tải dữ liệu biểu đồ..." />
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-[20px]"
          >
            {/* Unified Telemetry Strip — clean hairline cells, zero AI-slop rainbow cards */}
            <section className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Doanh thu tháng này
                </span>
                <p className="font-display text-[28px] font-bold leading-tight tabular-nums text-text-primary">
                  {dashboard ? <AnimatedVnd value={dashboard.monthRevenueVnd} /> : '—'}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-sans text-[12px] text-text-muted">
                  <span>
                    Hôm nay:{' '}
                    <strong className="tabular-nums text-text-secondary">
                      {dashboard ? formatVnd(dashboard.todayRevenueVnd) : '—'}
                    </strong>
                  </span>
                  {dashboard && dashboard.anomalyOrdersCount > 0 && (
                    <span className="font-semibold tabular-nums text-rose-400">
                      {dashboard.anomalyOrdersCount} đơn ngoại lệ
                    </span>
                  )}
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Gói đang hoạt động
                </span>
                <div className="flex items-baseline gap-2.5">
                  <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                    {dashboard ? <AnimatedNumber value={dashboard.activeMemberships} /> : '—'}
                  </p>
                  {dashboard && dashboard.newMembersThisMonth > 0 && (
                    <span className="font-sans text-[12px] font-semibold tabular-nums text-brand-orange">
                      +{dashboard.newMembersThisMonth} mới tháng này
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-sans text-[12px] text-text-muted">
                  <span>
                    Lượt vào hôm nay:{' '}
                    <strong className="tabular-nums text-text-secondary">
                      {dashboard ? dashboard.todayCheckIns : '—'}
                    </strong>
                  </span>
                  <span>
                    Sắp hết hạn:{' '}
                    <strong className="tabular-nums text-text-secondary">
                      {dashboard ? dashboard.expiringMemberships7Days : '—'}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Sĩ số các lớp
                </span>
                <div className="flex items-baseline gap-2.5">
                  <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                    {dashboard ? (
                      <AnimatedNumber value={dashboard.avgClassFillRatePct} decimals={1} suffix="%" />
                    ) : (
                      '—'
                    )}
                  </p>
                  <span className="font-sans text-[12px] tabular-nums text-text-muted">
                    {dashboard ? dashboard.openOrRunningClasses : '—'} lớp đang mở
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 font-sans text-[12px] text-text-muted">
                  <span>
                    Lớp ít học viên:{' '}
                    <strong
                      className={`tabular-nums ${lowEnrollmentCount > 0 ? 'text-rose-400' : 'text-text-secondary'}`}
                    >
                      {lowEnrollmentCount} lớp
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0 xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Điểm danh (30 ngày)
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                  {dashboard ? (
                    <AnimatedNumber
                      value={dashboard.avgAttendanceRate30DaysPct}
                      decimals={1}
                      suffix="%"
                    />
                  ) : (
                    '—'
                  )}
                </p>
                <div className="flex items-center justify-between gap-2 pt-1 font-sans text-[12px] text-text-muted">
                  <span>
                    Chờ xử lý:{' '}
                    <strong className="tabular-nums text-text-secondary">
                      {dashboard
                        ? dashboard.pendingActions.reduce((acc, item) => acc + item.count, 0)
                        : '—'}{' '}
                      mục
                    </strong>
                  </span>
                </div>
              </div>
            </section>

            {/* Primary Analytics Grid: 8 cols Time-Series + 4 cols Revenue Mix Donut */}
            <div className="grid grid-cols-1 gap-[20px] xl:grid-cols-12">
              <div className="min-w-0 xl:col-span-8">
                <RevenueActivityChart
                  fromDate={fromDate}
                  toDate={toDate}
                  revenue={revenueReport}
                  members={membersReport}
                  mode={chartMode}
                  onModeChange={setChartMode}
                />
              </div>
              <div className="min-w-0 xl:col-span-4">
                <RevenueMixDonut revenue={revenueReport} />
              </div>
            </div>

            {/* Operations Row: 7 cols Class Occupancy Chart + 5 cols Action Queue */}
            <div className="grid grid-cols-1 gap-[20px] xl:grid-cols-12">
              <div className="min-w-0 xl:col-span-7">
                <ClassOccupancyChart
                  classesReport={classesReport}
                  onOpenReports={() => onNavigate(ROUTES.MANAGER.REPORTS, { tab: 'classes' })}
                  onOpenClass={(classId) =>
                    onNavigate(ROUTES.MANAGER.CLASS_DETAIL.replace(':classId', String(classId)))
                  }
                />
              </div>

              <section className="flex min-w-0 flex-col justify-between rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md xl:col-span-5">
                <div>
                  <div className="flex items-center justify-between border-b border-white/[0.07] pb-[14px]">
                    <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                      Cần xử lý
                    </h2>
                    <span className="font-sans text-[12px] tabular-nums text-text-muted">
                      {(dashboard?.pendingActions.length ?? 0) + expiringMembers.length} mục
                    </span>
                  </div>

                  {(!dashboard || dashboard.pendingActions.length === 0) &&
                  expiringMembers.length === 0 ? (
                    <p className="py-10 text-center font-sans text-[13px] text-text-muted">
                      Không có mục nào cần xử lý.
                    </p>
                  ) : (
                    <ul className="mt-3 divide-y divide-white/[0.06]">
                      {dashboard?.pendingActions.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-1"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-sans text-[13px] font-medium text-text-primary">
                              {item.title}
                            </p>
                            <p className="mt-0.5 font-sans text-[12px] tabular-nums text-rose-400">
                              {item.count} mục cần xử lý
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onNavigate(item.targetRoute, getActionTab(item))}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-sans text-[12px] font-semibold text-brand-orange transition-colors hover:text-[#ff9433]"
                          >
                            <span>Mở</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      ))}

                      {expiringMembers.map((member) => (
                        <li
                          key={`${member.memberCode}-${member.endDate}`}
                          className="flex items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-sans text-[13px] font-medium text-text-primary">
                              {member.memberName}
                            </p>
                            <p className="mt-0.5 font-sans text-[12px] tabular-nums text-text-muted">
                              Gói hết hạn ngày {member.endDate}
                            </p>
                          </div>
                          <span className="shrink-0 font-sans text-[12px] font-semibold tabular-nums text-amber-400">
                            Còn {Math.max(0, Math.ceil(member.daysLeft))} ngày
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2 border-t border-white/[0.07] pt-[14px]">
                  <button
                    type="button"
                    onClick={() => onNavigate(ROUTES.MANAGER.TRANSACTIONS)}
                    className="flex cursor-pointer items-center justify-between rounded-[4px] border border-white/[0.08] bg-white/[0.02] px-3 py-2 font-sans text-[12px] font-medium text-text-secondary transition-colors hover:border-white/[0.18] hover:text-text-primary"
                  >
                    <span>Lịch sử giao dịch</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(ROUTES.MANAGER.AUDIT_LOGS)}
                    className="flex cursor-pointer items-center justify-between rounded-[4px] border border-white/[0.08] bg-white/[0.02] px-3 py-2 font-sans text-[12px] font-medium text-text-secondary transition-colors hover:border-white/[0.18] hover:text-text-primary"
                  >
                    <span>Nhật ký thao tác</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
                  </button>
                </div>
              </section>
            </div>
          </motion.div>
        )}
      </div>
    </ManagerPortalLayout>
  )
}
