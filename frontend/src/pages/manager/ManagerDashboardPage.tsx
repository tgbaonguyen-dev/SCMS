import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { motion } from 'motion/react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { formatSignedVnd } from '@/utils/currency'
import { Button } from '@/components/ui/Button'
import { KpiGridSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton'
import { PaginatedRows } from '@/components/management/PaginatedRows'
import { formatClassStatusVn, getEnumMeta, MEMBERSHIP_STATUS_META } from '@/utils/enumLabels'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getDashboardMembershipsApi,
  type MembershipView,
  getManagerDashboardApi,
  getMembersReportApi,
  getRevenueReportApi,
} from '@/features/reporting/api/managerApi'
import {
  RevenueActivityChart,
  RevenueComparison,
} from '@/features/reporting/components/ManagerAnalyticsCharts'
import type {
  ManagerDashboardDto,
  MembersReportDto,
  RevenueReportDto,
} from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { SurfaceCard } from '@/components/ui/SurfaceCard'
import { lastPage } from '@/features/management/managementQuery'
import { ManagementPagination, ManagementTable, ManagementTableState } from '@/components/management/ManagementTable'
import { managementCell, managementRow } from '@/components/management/managementPresentation'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { addDaysIso, formatDateVn, todayIsoVn } from '@/utils/date'

export interface ManagerDashboardPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  showOccupancy?: boolean
  membershipView?: MembershipView
  onLoggedOut: (reason: LogoutReason) => void
}

type RangeDays = 7 | 14 | 30

function getVnIsoDateOffset(offsetDays: number): string {
  return addDaysIso(todayIsoVn(), offsetDays)
}

export function ManagerDashboardPage(props: ManagerDashboardPageProps) {
  return props.membershipView
    ? <MembershipList key={props.membershipView} {...props} view={props.membershipView} />
    : <Dashboard {...props} />
}

function MembershipList({ onNavigate, onLoggedOut, view }: ManagerDashboardPageProps & { view: MembershipView }) {
  const purchased = view === 'purchased-memberships'
  const title = purchased ? 'Gói đã mua trong tháng' : 'Gói đang hoạt động'
  const [page, setPage] = useState(1)
  const load = useCallback((signal: AbortSignal) => getDashboardMembershipsApi(view, page, signal), [view, page])
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined
  if (data && page > lastPage(data.totalCount, data.pageSize)) setPage(lastPage(data.totalCount, data.pageSize))
  const headers = ['Mã thành viên', 'Học viên', 'Gói thành viên', 'Ngày bắt đầu', 'Ngày hết hạn']
  if (purchased) headers.push('Ngày mua', 'Trạng thái')

  return (
    <ManagerPortalLayout
      activeNav="home"
      title={title}
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={<Button variant="secondary" onClick={() => onNavigate(ROUTES.MANAGER.HOME)}>Về tổng quan</Button>}
    >
      <ManagementTable
        label={`Danh sách ${title.toLowerCase()}`}
        headers={headers}
        busy={resource.status === 'loading'}
        footer={<ManagementPagination page={data?.page ?? page} pageSize={data?.pageSize} totalCount={data?.totalCount} onPage={setPage} />}
      >
        {data?.items.length ? data.items.map(item => (
          <tr key={item.id} className={managementRow}>
            <td className={managementCell}>{item.memberCode ?? '—'}</td>
            <td className={managementCell}>{item.memberName}</td>
            <td className={managementCell}>{item.planName}</td>
            <td className={managementCell}>{formatDateVn(item.startDate)}</td>
            <td className={managementCell}>{formatDateVn(item.endDate)}</td>
            {purchased && (
              <>
                <td className={managementCell}>{item.purchasedOn ? formatDateVn(item.purchasedOn) : '—'}</td>
                <td className={managementCell}>{getEnumMeta(MEMBERSHIP_STATUS_META, item.status, '—').label}</td>
              </>
            )}
          </tr>
        )) : (
          <ManagementTableState
            columns={headers.length}
            resource={resource}
            unavailable="Không tải được danh sách gói."
            empty={purchased ? 'Chưa có gói nào được mua trong tháng này.' : 'Chưa có gói đang hoạt động.'}
            onRetry={retry}
          />
        )}
      </ManagementTable>
    </ManagerPortalLayout>
  )
}

function Dashboard({ onNavigate, onLoggedOut, showOccupancy }: ManagerDashboardPageProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(30)
  const [chartMode, setChartMode] = useState<'revenue' | 'activity'>('revenue')
  const [dashboard, setDashboard] = useState<ManagerDashboardDto | null>(null)
  const [revenueReport, setRevenueReport] = useState<RevenueReportDto | null>(null)
  const [membersReport, setMembersReport] = useState<MembersReportDto | null>(null)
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
        const [dashRes, revRes, memRes] = await Promise.allSettled([
          getManagerDashboardApi(signal),
          getRevenueReportApi({ fromDate, toDate, groupBy: 'day' }, signal),
          getMembersReportApi({ fromDate, toDate }, signal),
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

        setRevenueReport(revRes.status === 'fulfilled' ? revRes.value : null)
        if (memRes.status === 'fulfilled') setMembersReport(memRes.value)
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

  if (showOccupancy) {
    const rows = dashboard?.classOccupancy ?? []
    return (
      <ManagerPortalLayout
        activeNav="home"
        title="Sĩ số các lớp đang mở"
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
        headerAction={<Button variant="secondary" onClick={() => onNavigate(ROUTES.MANAGER.HOME)}>Về tổng quan</Button>}
      >
        {isLoading ? (
          <TableCardSkeleton columns={4} rows={5} label="Đang tải sĩ số..." />
        ) : errorMsg ? (
          <InlineBanner variant="error" title="Không tải được sĩ số" description={errorMsg}
            actionLabel="Thử lại" onAction={() => void loadAll()} />
        ) : rows.length ? (
          <PaginatedRows rows={rows}
            searchText={(item) => item.name} searchLabel="Tìm lớp đang mở"
            sorts={[
              { key: 'default', label: 'Thứ tự mặc định', compare: () => 0 },
              { key: 'name', label: 'Lớp A → Z', compare: (a, b) => a.name.localeCompare(b.name, 'vi') },
              { key: 'name-desc', label: 'Lớp Z → A', compare: (a, b) => b.name.localeCompare(a.name, 'vi') },
              { key: 'fill-desc', label: 'Lấp đầy: cao → thấp', compare: (a, b) => b.enrolledCount / b.capacity - a.enrolledCount / a.capacity },
              { key: 'fill-asc', label: 'Lấp đầy: thấp → cao', compare: (a, b) => a.enrolledCount / a.capacity - b.enrolledCount / b.capacity },
            ]} sortInHeaders>
            {visible => (
              <ManagementTable label="Sĩ số các lớp đang mở" columnSorts={{
                'Lớp học': { asc: 'name', desc: 'name-desc' },
                'Sĩ số / Sức chứa · Lấp đầy': { asc: 'fill-asc', desc: 'fill-desc', first: 'desc' },
              }} headers={['Lớp học', 'Trạng thái', 'Sĩ số / Sức chứa · Lấp đầy']}>
                {visible.map(item => (
                  <tr key={item.id} className={managementRow}>
                    <td className={managementCell}>
                      <button type="button" className="cursor-pointer text-left font-semibold text-brand-orange hover:underline"
                        onClick={() => onNavigate(ROUTES.MANAGER.CLASS_DETAIL.replace(':classId', String(item.id)))}>
                        {item.name}
                      </button>
                    </td>
                    <td className={managementCell}>{formatClassStatusVn(item.status)}</td>
                    <td className={managementCell}>{item.enrolledCount} / {item.capacity} · {' '}
                      {(item.enrolledCount / item.capacity).toLocaleString('vi-VN', { style: 'percent', maximumFractionDigits: 1 })}
                    </td>
                  </tr>
                ))}
              </ManagementTable>
            )}
          </PaginatedRows>
        ) : (
          <p className="text-sm text-text-muted">Chưa có lớp mở đăng ký hoặc đang diễn ra.</p>
        )}
      </ManagerPortalLayout>
    )
  }

  const openOccupancy = () => onNavigate(`${ROUTES.MANAGER.HOME}?view=class-occupancy`)

  return (
    <ManagerPortalLayout
      activeNav="home"
      title="Tổng Quan"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-[10px]">
          <span className="text-sm text-text-secondary">Kỳ doanh thu</span>
          <div
            role="group"
            aria-label="Khoảng thời gian thống kê"
            className="inline-flex rounded-[4px] border border-white/[0.09] bg-[#0a0a0d] p-[3px]"
          >
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={rangeDays === days}
                onClick={() => {
                  if (days !== rangeDays) {
                    setIsLoading(true)
                    setRevenueReport(null)
                    setMembersReport(null)
                    setRangeDays(days)
                  }
                }}
                className={`cursor-pointer rounded-[3px] px-2.5 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
                  rangeDays === days
                    ? 'bg-brand-orange text-text-inverse'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {days} ngày
              </button>
            ))}
          </div>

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
      <div className="flex flex-col gap-6">
        {errorMsg && (
          <InlineBanner variant="error" title="Không thể tải dashboard" description={errorMsg} />
        )}

        {!isLoading && !revenueReport && (
          <InlineBanner variant="error" title="Không thể tải doanh thu" description="Chưa có số liệu cho kỳ đã chọn. Vui lòng thử lại sau." />
        )}
        {isLoading && !dashboard ? (
          <div className="flex flex-col gap-6">
            <KpiGridSkeleton count={4} />
            <TableCardSkeleton columns={5} rows={4} label="Đang tải dữ liệu biểu đồ..." />
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col gap-6"
          >
            <section className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-xl border border-border-default bg-bg-card md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <button
                type="button"
                onClick={() => onNavigate(`${ROUTES.MANAGER.REPORTS}?tab=revenue&range=${rangeDays}d`)}
                className="cursor-pointer text-left hover:bg-brand-orange/5 focus-visible:outline-2 focus-visible:outline-brand-orange flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]"
              >
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Doanh thu thuần ({rangeDays} ngày)
                </span>
                <span className="text-kpi font-bold tabular-nums text-text-primary">
                  {revenueReport ? formatSignedVnd(revenueReport.netRevenueVnd) : '—'}
                </span>
                <span className="pt-1 font-sans text-xs text-text-muted">
                  Doanh thu hôm nay:{' '}
                  <strong className="tabular-nums text-text-secondary">
                    {dashboard ? formatSignedVnd(dashboard.todayRevenueVnd) : '—'}
                  </strong>
                </span>
              </button>

              <div className="relative flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px] hover:bg-brand-orange/5 md:border-l md:border-white/[0.07] xl:border-l-0">
                <button
                  type="button"
                  onClick={() => onNavigate(`${ROUTES.MANAGER.HOME}?view=active-memberships`)}
                  className="cursor-pointer text-left font-sans text-[12px] font-medium text-text-muted after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:outline-brand-orange"
                >
                  Gói đang hoạt động
                </button>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="text-kpi font-bold tabular-nums text-text-primary">
                    {dashboard ? <AnimatedNumber value={dashboard.activeMemberships} /> : '—'}
                  </span>
                  {dashboard && dashboard.membershipsPurchasedThisMonth > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigate(`${ROUTES.MANAGER.HOME}?view=purchased-memberships`)}
                      className="relative z-10 cursor-pointer font-sans text-[12px] font-semibold tabular-nums text-brand-orange underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand-orange"
                    >
                      +{dashboard.membershipsPurchasedThisMonth} gói mới tháng này
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={openOccupancy}
                className="cursor-pointer text-left hover:bg-brand-orange/5 focus-visible:outline-2 focus-visible:outline-brand-orange flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] xl:border-t-0"
              >
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Sĩ số các lớp
                </span>
                <span className="flex items-baseline gap-2.5">
                  <span className="text-kpi font-bold tabular-nums text-text-primary">
                    {dashboard ? (
                      <AnimatedNumber value={dashboard.avgClassFillRatePct} decimals={1} suffix="%" />
                    ) : (
                      '—'
                    )}
                  </span>
                  <span className="font-sans text-[12px] tabular-nums text-text-muted">
                    {dashboard ? dashboard.openOrRunningClasses : '—'} lớp đang mở đăng ký hoặc đang học
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate(`${ROUTES.MANAGER.REPORTS}?tab=attendance&range=30d`)}
                className="cursor-pointer text-left hover:bg-brand-orange/5 focus-visible:outline-2 focus-visible:outline-brand-orange flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0 xl:border-t-0"
              >
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Điểm danh (30 ngày)
                </span>
                <span className="text-kpi font-bold tabular-nums text-text-primary">
                  {dashboard ? (
                    <AnimatedNumber
                      value={dashboard.avgAttendanceRate30DaysPct}
                      decimals={1}
                      suffix="%"
                    />
                  ) : (
                    '—'
                  )}
                </span>
              </button>
            </section>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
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
                <RevenueComparison revenue={revenueReport} />
              </div>
            </div>

            <SurfaceCard aria-labelledby="occupancy-heading">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-[14px]">
                <h2 id="occupancy-heading" className="text-section-heading font-semibold text-text-primary">
                  Sĩ số từng lớp
                </h2>
                <button type="button" onClick={openOccupancy} className="cursor-pointer text-xs font-semibold text-brand-orange hover:underline">
                  Xem tất cả
                </button>
              </div>
              {dashboard?.classOccupancy?.length ? (
                <ul className="mt-2 divide-y divide-border-divider">
                  {dashboard.classOccupancy.slice(0, 5).map(item => {
                    const ratio = item.enrolledCount / item.capacity
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onNavigate(ROUTES.MANAGER.CLASS_DETAIL.replace(':classId', String(item.id)))}
                          className="group flex w-full cursor-pointer flex-col gap-2 rounded-md px-1 py-3 text-left hover:bg-white/[0.03] focus-visible:outline-offset-[-2px]"
                        >
                          <span className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
                            <span className="min-w-0 break-words font-semibold group-hover:text-brand-orange">{item.name}</span>
                            <span className="whitespace-nowrap tabular-nums text-text-secondary">
                              {item.enrolledCount} / {item.capacity}
                              <span className="ml-3 inline-block min-w-14 text-right text-brand-orange">
                                {ratio.toLocaleString('vi-VN', { style: 'percent', maximumFractionDigits: 1 })}
                              </span>
                            </span>
                          </span>
                          <span aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                            <span className="block h-full rounded-full bg-brand-orange" style={{ width: `${ratio * 100}%` }} />
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="py-12 text-center text-sm text-text-muted">
                  {dashboard ? 'Chưa có lớp mở đăng ký hoặc đang diễn ra.' : 'Không tải được sĩ số.'}
                </p>
              )}
            </SurfaceCard>
          </motion.div>
        )}
      </div>
    </ManagerPortalLayout>
  )
}
