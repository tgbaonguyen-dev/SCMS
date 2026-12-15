import { PaginatedRows } from '@/components/management/PaginatedRows'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { AnimatedNumber, AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { DatePicker } from '@/components/ui/DatePicker'
import { Select } from '@/components/ui/Select'
import { KpiGridSkeleton, TableCardSkeleton } from '@/components/ui/Skeleton'
import { ROUTES } from '@/config/routes'
import { RefundHistoryPanel } from '@/features/payments/components/RefundHistoryPanel'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { exportReportFileApi } from '@/features/reporting/api/managerApi'
import {
  ClassOccupancyChart,
  RevenueActivityChart,
  RevenueMixDonut,
} from '@/features/reporting/components/ManagerAnalyticsCharts'
import { useReportCatalog } from '@/features/reporting/hooks/useReportCatalog'
import { useReportData } from '@/features/reporting/hooks/useReportData'
import type {
  ReportExportFormat,
  ReportTabType,
} from '@/features/reporting/types/manager.types'
import {
  buildReportQuery,
  canFilterByCoach,
  CLASS_STATUS_OPTIONS,
  classChoices,
  coachChoices,
  collectorChoices,
  courseChoices,
  defaultReportFilters,
  MEMBERSHIP_STATUS_OPTIONS,
  reconcileFilters,
  reportHasExportData,
  reportQueryKey,
  REVENUE_METHOD_OPTIONS,
  REVENUE_ORDER_TYPE_OPTIONS,
  sportChoices,
  validateDateRange,
  visibleReportTabs,
  type ReportFilters,
  type SelectChoice,
} from '@/features/reporting/utils/reportFilters'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { CoachPortalLayout } from '@/layouts/DashboardLayout/CoachPortalLayout'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { ErrorPage } from '@/pages/shared/ErrorPage'
import { formatVnd } from '@/utils/currency'
import { saveBlobAsFile } from '@/utils/download'
import { addDaysIso, formatDateVn } from '@/utils/date'
import { formatClassStatusVn } from '@/utils/enumLabels'

export interface ReportsWorkspaceProps {
  initialTab?: ReportTabType
  initialRange?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const REPORT_TABS: Array<{ id: ReportTabType; label: string }> = [
  { id: 'members', label: 'Thành viên' },
  { id: 'classes', label: 'Lớp học' },
  { id: 'revenue', label: 'Doanh thu' },
  { id: 'attendance', label: 'Điểm danh' },
]

const FIELD_LABEL = 'flex min-w-[140px] flex-col gap-[4px] font-sans text-[12px] text-text-secondary'
const CONTROL =
  'h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none'

interface FilterSelectProps {
  label: string
  value: string
  choices: readonly SelectChoice[]
  onChange: (value: string) => void
  disabled?: boolean
  testId: string
}

function FilterSelect({ label, value, choices, onChange, disabled, testId }: FilterSelectProps) {
  return (
    <label className={FIELD_LABEL}>
      <span>{label}</span>
      <Select
        value={value}
        options={choices}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={CONTROL}
        data-testid={testId}
        aria-label={label}
      />
    </label>
  )
}

/** Report workspace shared by the Manager, Receptionist and Coach portals (authorized tabs only). */
export function ReportsWorkspace({ initialTab = 'members', initialRange, onNavigate, onLoggedOut }: ReportsWorkspaceProps) {
  const { session } = useAuth()
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  const role = session?.user.role ?? USER_ROLE.Member

  const tabs = useMemo(() => visibleReportTabs(role, hasPermission), [role, hasPermission])
  const [requestedTab, setActiveTab] = useState<ReportTabType>(initialTab)
  // A tab the user may not open is never shown or requested: fall back to the first allowed one.
  const activeTab: ReportTabType = tabs.includes(requestedTab) ? requestedTab : (tabs[0] ?? 'members')

  // One filter state for every tab: switching tabs and retrying keep the valid selections.
  const [rawFilters, setRawFilters] = useState<ReportFilters>(() => {
    const initial = defaultReportFilters()
    const days = [7, 14, 30].find(value => initialRange === `${value}d`)
    return days ? { ...initial, fromDate: addDaysIso(initial.toDate, 1 - days) } : initial
  })
  const [reloadCounter, setReloadCounter] = useState(0)
  const [exportingFormat, setExportingFormat] = useState<ReportExportFormat | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null)

  const needsCatalog = tabs.includes('classes') || tabs.includes('attendance')
  const needsCollectors = activeTab === 'revenue'
  const { catalog, catalogStatus, collectorsStatus, retry: retryLookups } = useReportCatalog({
    needsCatalog,
    needsCollectors,
    fromDate: rawFilters.fromDate,
    toDate: rawFilters.toDate,
  })

  // Selections the parents or the authorized lookup data no longer allow never reach a request.
  const lookupReady = useMemo(
    () => ({ catalog: catalogStatus === 'ready', collectors: collectorsStatus === 'ready' }),
    [catalogStatus, collectorsStatus],
  )
  const reconciled = useMemo(
    () => reconcileFilters(rawFilters, catalog, lookupReady),
    [rawFilters, catalog, lookupReady],
  )
  const filters = reconciled.filters
  const notifiedRef = useRef('')
  useEffect(() => {
    const cleared = reconciled.cleared.join(', ')
    if (cleared && cleared !== notifiedRef.current) {
      showToast({
        variant: 'info',
        title: 'Đã bỏ chọn bộ lọc không còn phù hợp',
        description: cleared,
      })
    }
    notifiedRef.current = cleared
  }, [reconciled, showToast])

  const changeFilters = useCallback(
    (patch: Partial<ReportFilters>) => {
      setExportSuccessMsg(null)
      setExportError(null)
      // Reconcile at once so an incompatible child never produces a request of its own.
      const result = reconcileFilters({ ...filters, ...patch }, catalog, lookupReady)
      setRawFilters(result.filters)
      if (result.cleared.length > 0) {
        showToast({
          variant: 'info',
          title: 'Đã bỏ chọn bộ lọc không còn phù hợp',
          description: result.cleared.join(', '),
        })
      }
    },
    [filters, catalog, lookupReady, showToast],
  )

  const dateError = validateDateRange(filters.fromDate, filters.toDate)
  const query = useMemo(() => buildReportQuery(activeTab, filters, role), [activeTab, filters, role])
  const currentKey = reportQueryKey(activeTab, query)
  const {
    reports,
    status: dataStatus,
    errorMessage,
    loadedKey,
  } = useReportData(activeTab, query, tabs.length > 0 && dateError === null, reloadCounter)

  const membersReport = reports.members
  const classesReport = reports.classes
  const revenueReport = reports.revenue
  const attendanceReport = reports.attendance
  const isLoading = dataStatus === 'loading'
  const fromDate = filters.fromDate
  const toDate = filters.toDate

  const hasExportData = reportHasExportData(activeTab, reports)
  // The file is only offered for the selection that is on screen right now.
  const canExport =
    dataStatus === 'ready' && loadedKey === currentKey && hasExportData && exportingFormat === null

  const attendanceChartData = useMemo(() => {
    if (!attendanceReport) return []
    return attendanceReport.byClass.map((row) => ({
      classId: row.classId,
      name: row.className.length > 18 ? `${row.className.slice(0, 16)}…` : row.className,
      fullName: row.className,
      presentCount: row.presentCount,
      lateCount: row.lateCount,
      absentCount: row.absentCount,
      attendanceRatePct: row.attendanceRatePct,
    }))
  }, [attendanceReport])

  const handleExport = async (format: ReportExportFormat) => {
    if (!canExport) return
    setExportingFormat(format)
    setExportError(null)
    setExportSuccessMsg(null)
    try {
      const result = await exportReportFileApi(activeTab, format, query)
      const downloadFilename =
        result.filename || `kinetra-report-${activeTab}-${fromDate}_${toDate}.${format}`
      saveBlobAsFile(result.blob, downloadFilename)
      setExportSuccessMsg(`Đã xuất tệp ${downloadFilename} thành công.`)
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Xuất báo cáo thất bại.')
    } finally {
      setExportingFormat(null)
    }
  }

  if (tabs.length === 0) return <ErrorPage status={403} onNavigate={onNavigate} />

  const layoutProps = {
    activeNav: 'reports' as const,
    title: role === USER_ROLE.Coach ? 'Báo Cáo Lớp' : 'Báo Cáo',
    onNavigate,
    onLoggedOut,
    headerAction: (
      <div className="flex flex-wrap items-center gap-[10px]">
        <Button
          type="button"
          variant="secondary"
          disabled={!canExport}
          isLoading={exportingFormat === 'xlsx'}
          loadingText="Đang xuất Excel..."
          data-testid="report-export-xlsx"
          onClick={() => {
            void handleExport('xlsx')
          }}
        >
          Xuất Excel (.xlsx)
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!canExport}
          isLoading={exportingFormat === 'pdf'}
          loadingText="Đang xuất PDF..."
          data-testid="report-export-pdf"
          onClick={() => {
            void handleExport('pdf')
          }}
        >
          Xuất PDF (.pdf)
        </Button>
      </div>
    ),
  }
  const Layout =
    role === USER_ROLE.Manager
      ? ManagerPortalLayout
      : role === USER_ROLE.Receptionist
        ? ReceptionPortalLayout
        : CoachPortalLayout

  const showClassFilters = activeTab === 'classes' || activeTab === 'attendance'
  const lookupsLoading = catalogStatus === 'loading'
  const bannerError = dateError ?? errorMessage ?? exportError

  return (
    <Layout {...layoutProps}>
      <div className="flex flex-col gap-[20px]">
        {/* Tabs + Shared Filter Bar */}
        <div className="flex flex-wrap items-end justify-between gap-[14px] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[16px] backdrop-blur-md">
          <div className="flex flex-wrap gap-[8px]" role="tablist" aria-label="Nhóm báo cáo">
            {REPORT_TABS.filter((tab) => tabs.includes(tab.id)).map((tab) => {
              const isActive = tab.id === activeTab
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.id)
                    setExportSuccessMsg(null)
                    setExportError(null)
                  }}
                  className={`whitespace-nowrap rounded-[6px] border px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
                      : 'border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-end gap-[10px]" data-testid="report-filters">
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Từ ngày</span>
              <DatePicker
                value={filters.fromDate}
                onChange={(e) => changeFilters({ fromDate: e.target.value })}
                className={CONTROL}
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đến ngày</span>
              <DatePicker
                value={filters.toDate}
                onChange={(e) => changeFilters({ toDate: e.target.value })}
                className={CONTROL}
              />
            </label>

            {activeTab === 'members' && (
              <FilterSelect
                label="Trạng thái gói"
                testId="filter-membership-status"
                value={filters.membershipStatus}
                choices={MEMBERSHIP_STATUS_OPTIONS}
                onChange={(value) => changeFilters({ membershipStatus: value })}
              />
            )}

            {showClassFilters && (
              <>
                <FilterSelect
                  label="Môn học"
                  testId="filter-sport"
                  value={filters.sportId}
                  choices={sportChoices(catalog)}
                  disabled={lookupsLoading}
                  onChange={(value) => changeFilters({ sportId: value })}
                />
                <FilterSelect
                  label="Khóa học"
                  testId="filter-course"
                  value={filters.courseId}
                  choices={courseChoices(catalog, filters)}
                  disabled={lookupsLoading}
                  onChange={(value) => changeFilters({ courseId: value })}
                />
                {canFilterByCoach(role) && (
                  <FilterSelect
                    label="Huấn luyện viên"
                    testId="filter-coach"
                    value={filters.coachId}
                    choices={coachChoices(catalog, filters)}
                    disabled={lookupsLoading}
                    onChange={(value) => changeFilters({ coachId: value })}
                  />
                )}
              </>
            )}
            {activeTab === 'classes' && (
              <FilterSelect
                label="Trạng thái lớp"
                testId="filter-class-status"
                value={filters.classStatus}
                choices={CLASS_STATUS_OPTIONS}
                onChange={(value) => changeFilters({ classStatus: value })}
              />
            )}
            {activeTab === 'attendance' && (
              <FilterSelect
                label="Lớp"
                testId="filter-class"
                value={filters.classId}
                choices={classChoices(catalog, filters)}
                disabled={lookupsLoading}
                onChange={(value) => changeFilters({ classId: value })}
              />
            )}

            {activeTab === 'revenue' && (
              <>
                <FilterSelect
                  label="Loại đơn"
                  testId="filter-order-type"
                  value={filters.orderType}
                  choices={REVENUE_ORDER_TYPE_OPTIONS}
                  onChange={(value) => changeFilters({ orderType: value })}
                />
                <FilterSelect
                  label="Phương thức thanh toán"
                  testId="filter-method"
                  value={filters.method}
                  choices={REVENUE_METHOD_OPTIONS}
                  onChange={(value) => changeFilters({ method: value })}
                />
                <FilterSelect
                  label="Người thu"
                  testId="filter-collector"
                  value={filters.collectorId}
                  choices={collectorChoices(catalog)}
                  disabled={collectorsStatus === 'loading'}
                  onChange={(value) => changeFilters({ collectorId: value })}
                />
                <FilterSelect
                  label="Nhóm theo"
                  testId="filter-group-by"
                  value={filters.groupBy}
                  choices={[
                    { value: 'day', label: 'Theo ngày' },
                    { value: 'month', label: 'Theo tháng' },
                  ]}
                  onChange={(value) => changeFilters({ groupBy: value === 'month' ? 'month' : 'day' })}
                />
              </>
            )}
          </div>
        </div>

        {bannerError && (
          <InlineBanner
            variant="error"
            title="Lỗi báo cáo"
            description={bannerError}
            actionLabel={errorMessage && !dateError ? 'Thử lại' : undefined}
            onAction={errorMessage && !dateError ? () => setReloadCounter((n) => n + 1) : undefined}
          />
        )}
        {(catalogStatus === 'error' || collectorsStatus === 'error') && (
          <InlineBanner
            variant="warning"
            title="Không tải được danh sách bộ lọc"
            description="Các bộ lọc theo môn, khóa học, huấn luyện viên, lớp hoặc người thu chưa dùng được."
            actionLabel="Thử lại"
            onAction={retryLookups}
          />
        )}
        {exportSuccessMsg && (
          <InlineBanner variant="success" title="Xuất tệp thành công" description={exportSuccessMsg} />
        )}

        {isLoading && (
          <div className="flex flex-col gap-[20px]" data-testid="report-loading">
            <KpiGridSkeleton count={4} />
            <TableCardSkeleton columns={5} rows={4} label="Đang tải báo cáo..." />
          </div>
        )}

        {dataStatus === 'ready' && !hasExportData && (
          <p
            data-testid="report-empty"
            className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 px-[16px] py-[14px] text-center font-sans text-[13px] text-text-muted"
          >
            Không có dữ liệu phù hợp với bộ lọc đã chọn. Hãy thay đổi bộ lọc hoặc khoảng thời gian.
          </p>
        )}

        {/* TAB 1: MEMBERS */}
        {!isLoading && activeTab === 'members' && membersReport && (
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-[20px]"
          >
            <section className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Thành viên mới
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                  <AnimatedNumber value={membersReport.totalNewMembers} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Gói đang hiệu lực
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-emerald-400">
                  <AnimatedNumber value={membersReport.activeMemberships} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Gói sắp hết hạn
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-amber-400">
                  <AnimatedNumber value={membersReport.expiringSoonCount} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0 xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Tổng lượt check-in
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-brand-orange">
                  <AnimatedNumber value={membersReport.totalCheckIns} />
                </p>
              </div>
            </section>

            <RevenueActivityChart
              fromDate={fromDate}
              toDate={toDate}
              revenue={revenueReport}
              members={membersReport}
              mode="activity"
              onModeChange={(nextMode) => {
                if (nextMode === 'revenue') {
                  setActiveTab('revenue')
                  setExportSuccessMsg(null)
                }
              }}
            />

            {/* Expiring Memberships Table */}
            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
              <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Danh sách gói thành viên sắp hết hạn
              </h3>
              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                <PaginatedRows rows={membersReport.expiringMemberships}>
                  {(pageRows) => (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-[13px]">
                        <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Mã gói thành viên</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Ngày hết hạn</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Còn lại</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {membersReport.expiringMemberships.length === 0 && (
                            <tr>
                              <td colSpan={4} className="px-4 py-6 text-center text-text-muted">
                                Không có gói thành viên sắp hết hạn.
                              </td>
                            </tr>
                          )}
                          {pageRows.map((m) => (
                            <tr key={m.membershipId} data-testid="report-expiring-row" className="transition-colors hover:bg-white/[0.03]">
                              <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">
                                {m.memberName}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-mono text-text-secondary">
                                #{m.membershipId}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">{formatDateVn(m.endDate)}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-amber-400">
                                {m.daysLeft} ngày
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PaginatedRows>
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 2: CLASSES */}
        {!isLoading && activeTab === 'classes' && classesReport && (
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-[20px]"
          >
            <section className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Tổng số lớp
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                  <AnimatedNumber value={classesReport.totalClasses} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Sĩ số trung bình
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-brand-orange">
                  <AnimatedNumber value={classesReport.avgFillRatePct} decimals={1} suffix="%" />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Lớp dưới sĩ số tối thiểu
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-amber-400">
                  <AnimatedNumber value={classesReport.lowEnrollmentCount} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0 xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Buổi chưa ghi kết quả
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-rose-400">
                  <AnimatedNumber value={classesReport.missingResultSessionsCount} />
                </p>
              </div>
            </section>

            <ClassOccupancyChart
              classesReport={classesReport}
              onOpenReports={() => onNavigate(ROUTES.MANAGER.CLASSES)}
              onOpenClass={(classId) =>
                onNavigate(ROUTES.MANAGER.CLASS_DETAIL.replace(':classId', String(classId)))
              }
            />

            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
              <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Sĩ số, buổi học và đánh giá từng lớp
              </h3>
              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                <PaginatedRows rows={classesReport.classes}>
                  {(pageRows) => (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-[13px]">
                        <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Lớp học</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Môn học</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Huấn luyện viên</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Sĩ số</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Buổi chuẩn</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Buổi thực tế</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Đã học</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Lấp đầy</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Điểm lớp</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Điểm HLV</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {classesReport.classes.length === 0 && (
                            <tr>
                              <td colSpan={11} className="px-4 py-6 text-center text-text-muted">
                                Không có lớp nào phù hợp với bộ lọc.
                              </td>
                            </tr>
                          )}
                          {pageRows.map((cls) => (
                            <tr key={cls.classId} data-testid="report-class-row" className="transition-colors hover:bg-white/[0.03]">
                              <td className="min-w-[180px] px-4 py-3 font-medium text-text-primary">
                                {cls.className}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                                {cls.sportName ?? '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                                {cls.coachName ?? '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <span className="rounded-full bg-bg-elevated px-[8px] py-[2px] text-[11px] font-semibold text-text-secondary">
                                  {formatClassStatusVn(cls.status)}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-primary">
                                {cls.enrolledCount}/{cls.maxStudents}
                              </td>
                              <td className="px-4 py-3 tabular-nums">{cls.standardSessions}</td>
                              <td className="px-4 py-3 tabular-nums">{cls.actualSessions}</td>
                              <td className="px-4 py-3 tabular-nums">{cls.completedSessions}</td>
                              <td className="whitespace-nowrap px-4 py-3">
                                <div className="flex items-center gap-[8px]">
                                  <div className="h-[6px] w-[72px] overflow-hidden rounded-full bg-bg-elevated">
                                    <div
                                      className={`h-full rounded-full ${
                                        cls.isLowEnrollment
                                          ? 'bg-amber-400'
                                          : 'bg-brand-orange'
                                      }`}
                                      style={{ width: `${Math.min(100, cls.fillRatePct)}%` }}
                                    />
                                  </div>
                                  <span className="text-[12px] font-semibold tabular-nums text-text-primary">
                                    {cls.fillRatePct.toFixed(1)}%
                                  </span>
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-text-secondary">
                                {cls.avgClassRating ? `${cls.avgClassRating.toFixed(1)}★` : '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-text-secondary">
                                {cls.avgCoachRating ? `${cls.avgCoachRating.toFixed(1)}★` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PaginatedRows>
              </div>
            </section>

            {classesReport.missingResultSessions.length > 0 && (
              <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
                <h3 className="mb-[12px] font-display text-[17px] font-bold tracking-[-0.01em] text-amber-400">
                  Buổi học đã qua chưa ghi kết quả
                </h3>
                <PaginatedRows rows={classesReport.missingResultSessions}>
                  {(pageRows) => (
                    <ul className="divide-y divide-white/[0.06] font-sans text-[13px]">
                      {pageRows.map((ses) => (
                        <li
                          key={ses.sessionId}
                          className="flex flex-wrap items-center justify-between gap-[10px] py-[10px]"
                        >
                          <span className="font-medium text-text-primary">
                            {ses.className} — Buổi #{ses.seqNo}
                          </span>
                          <span className="text-text-secondary">
                            Ngày {ses.sessionDate} · HLV {ses.coachName}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </PaginatedRows>
              </section>
            )}
          </motion.div>
        )}

        {/* TAB 3: REVENUE */}
        {!isLoading && activeTab === 'revenue' && revenueReport && (
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-[20px]"
          >
            <section className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Doanh thu gộp
                </span>
                <p className="font-display text-[26px] font-bold leading-tight tabular-nums text-text-primary">
                  <AnimatedVnd value={revenueReport.grossRevenueVnd} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Đã hoàn tiền
                </span>
                <p className="font-display text-[26px] font-bold leading-tight tabular-nums text-rose-400">
                  -<AnimatedVnd value={revenueReport.totalRefundedVnd} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Doanh thu thuần
                </span>
                <p className="font-display text-[26px] font-bold leading-tight tabular-nums text-emerald-400">
                  <AnimatedVnd value={revenueReport.netRevenueVnd} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0 xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  VietQR / Tiền mặt
                </span>
                <div className="space-y-0.5 tabular-nums">
                  <p className="font-sans text-[13px] font-semibold text-text-primary">
                    QR: <AnimatedVnd value={revenueReport.vietQrRevenueVnd} />
                  </p>
                  <p className="font-sans text-[13px] text-text-secondary">
                    Tiền mặt: <AnimatedVnd value={revenueReport.cashRevenueVnd} />
                  </p>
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
                  mode="revenue"
                  onModeChange={(nextMode) => {
                    if (nextMode === 'activity') {
                      setActiveTab('members')
                      setExportSuccessMsg(null)
                    }
                  }}
                />
              </div>
              <div className="min-w-0 xl:col-span-4">
                <RevenueMixDonut revenue={revenueReport} />
              </div>
            </div>

            {/* Revenue breakdown by Membership Plan (with renewals) & by Sport */}
            <div className="grid grid-cols-1 gap-[20px] xl:grid-cols-2">
              <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
                <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                  Doanh thu theo từng Gói thành viên
                </h3>
                <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                  <PaginatedRows rows={revenueReport.byMembershipPlan}>
                    {(pageRows) => (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left font-sans text-[13px]">
                          <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                            <tr>
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Gói thành viên</th>
                              <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Số đơn</th>
                              <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Gia hạn nối tiếp</th>
                              <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Doanh thu</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {revenueReport.byMembershipPlan.length === 0 ? (
                              <tr>
                                <td colSpan={4} className="px-4 py-6 text-center text-text-muted">
                                  Chưa có đơn gói thành viên trong kỳ này.
                                </td>
                              </tr>
                            ) : (
                              pageRows.map((row) => (
                                <tr key={row.planName} className="transition-colors hover:bg-white/[0.03]">
                                  <td className="px-4 py-3 font-medium text-text-primary">{row.planName}</td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-text-secondary">
                                    {row.orderCount}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-emerald-400">
                                    {row.renewalCount}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-text-primary">
                                    {formatVnd(row.amountVnd)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </PaginatedRows>
                </div>
              </section>

              <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
                <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                  Doanh thu lớp học theo Bộ môn
                </h3>
                <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                  <PaginatedRows rows={revenueReport.bySport}>
                    {(pageRows) => (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left font-sans text-[13px]">
                          <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                            <tr>
                              <th className="whitespace-nowrap px-4 py-3 font-medium">Bộ môn</th>
                              <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Lượt đăng ký</th>
                              <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Doanh thu</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.05]">
                            {revenueReport.bySport.length === 0 ? (
                              <tr>
                                <td colSpan={3} className="px-4 py-6 text-center text-text-muted">
                                  Chưa có đơn học phí lớp trong kỳ này.
                                </td>
                              </tr>
                            ) : (
                              pageRows.map((row) => (
                                <tr key={row.sportName} className="transition-colors hover:bg-white/[0.03]">
                                  <td className="px-4 py-3 font-medium text-text-primary">{row.sportName}</td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-text-secondary">
                                    {row.orderCount}
                                  </td>
                                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-text-primary">
                                    {formatVnd(row.amountVnd)}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </PaginatedRows>
                </div>
              </section>
            </div>

            {/* Cash by Collector Table */}
            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
              <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Đối soát tiền mặt theo người thu
              </h3>
              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                <PaginatedRows rows={revenueReport.cashByCollector}>
                  {(pageRows) => (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-[13px]">
                        <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Ngày</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Nhân viên thu</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Tổng tiền mặt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {revenueReport.cashByCollector.length === 0 && (
                            <tr>
                              <td colSpan={3} className="px-4 py-6 text-center text-text-muted">
                                Không có thu tiền mặt phù hợp với bộ lọc.
                              </td>
                            </tr>
                          )}
                          {pageRows.map((row) => (
                            <tr key={`${row.date}-${row.collectorId}`} className="transition-colors hover:bg-white/[0.03]">
                              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">{formatDateVn(row.date)}</td>
                              <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">
                                {row.collectorName}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-text-primary">
                                {formatVnd(row.cashAmountVnd)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PaginatedRows>
              </div>
            </section>
          </motion.div>
        )}

        {/* TAB 4: ATTENDANCE */}
        {!isLoading && activeTab === 'attendance' && attendanceReport && (
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col gap-[20px]"
          >
            <section className="grid grid-cols-1 divide-y divide-white/[0.07] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px]">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Tỷ lệ có mặt chung
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-emerald-400">
                  <AnimatedNumber value={attendanceReport.overallAttendanceRatePct} decimals={1} suffix="%" />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Có mặt
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-text-primary">
                  <AnimatedNumber value={attendanceReport.totalPresent} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Đi trễ
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-amber-400">
                  <AnimatedNumber value={attendanceReport.totalLate} />
                </p>
              </div>
              <div className="flex min-w-0 flex-col justify-between gap-2 border-t border-white/[0.07] px-[22px] py-[18px] md:border-l md:border-white/[0.07] xl:border-l-0 xl:border-t-0">
                <span className="font-sans text-[12px] font-medium text-text-muted">
                  Vắng mặt
                </span>
                <p className="font-display text-[30px] font-bold leading-none tabular-nums text-rose-400">
                  <AnimatedNumber value={attendanceReport.totalAbsent} />
                </p>
              </div>
            </section>

            {/* Attendance Recharts BarChart */}
            <section className="flex min-w-0 flex-col rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-[14px]">
                <h3 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                  Phân bổ điểm danh theo lớp
                </h3>
                <div className="flex flex-wrap items-center gap-4 font-sans text-[12px] text-text-secondary">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#10b981]" />
                    Có mặt
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#f59e0b]" />
                    Đi trễ
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#f43f5e]" />
                    Vắng
                  </span>
                </div>
              </div>

              {attendanceChartData.length === 0 ? (
                <div className="flex items-center justify-center py-12 font-sans text-[13px] text-text-muted">
                  Chưa có dữ liệu điểm danh trong khoảng thời gian này.
                </div>
              ) : (
                <div className="mt-[18px] h-[270px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={attendanceChartData}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                      barGap={3}
                    >
                      <CartesianGrid
                        stroke="rgba(255,255,255,0.06)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                        tick={{ fill: '#71717a', fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                        width={42}
                        tick={{ fill: '#71717a', fontSize: 11 }}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                        content={({ active, payload }) => {
                          if (!active || !payload || payload.length === 0) return null
                          const row = payload[0].payload as (typeof attendanceChartData)[number]
                          return (
                            <div className="rounded-[6px] border border-white/[0.12] bg-[#111116]/95 px-3.5 py-2.5 font-sans text-[12px] shadow-2xl backdrop-blur-md">
                              <p className="font-semibold text-text-primary">{row.fullName}</p>
                              <div className="mt-1.5 space-y-1 tabular-nums">
                                <p className="flex items-center justify-between gap-5 text-text-secondary">
                                  <span>Có mặt</span>
                                  <span className="font-semibold text-emerald-400">
                                    {row.presentCount}
                                  </span>
                                </p>
                                <p className="flex items-center justify-between gap-5 text-text-secondary">
                                  <span>Đi trễ</span>
                                  <span className="font-semibold text-amber-400">
                                    {row.lateCount}
                                  </span>
                                </p>
                                <p className="flex items-center justify-between gap-5 text-text-secondary">
                                  <span>Vắng</span>
                                  <span className="font-semibold text-rose-400">
                                    {row.absentCount}
                                  </span>
                                </p>
                                <p className="flex items-center justify-between gap-5 border-t border-white/[0.08] pt-1 text-text-muted">
                                  <span>Tỷ lệ có mặt</span>
                                  <span className="font-semibold text-text-primary">
                                    {row.attendanceRatePct.toFixed(1)}%
                                  </span>
                                </p>
                              </div>
                            </div>
                          )
                        }}
                      />
                      <Bar
                        dataKey="presentCount"
                        name="Có mặt"
                        fill="#10b981"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={20}
                      />
                      <Bar
                        dataKey="lateCount"
                        name="Đi trễ"
                        fill="#f59e0b"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={20}
                      />
                      <Bar
                        dataKey="absentCount"
                        name="Vắng"
                        fill="#f43f5e"
                        radius={[3, 3, 0, 0]}
                        maxBarSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
              <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Chi tiết điểm danh theo từng lớp
              </h3>
              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                <PaginatedRows rows={attendanceReport.byClass}>
                  {(pageRows) => (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left font-sans text-[13px]">
                        <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Lớp học</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Môn học</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Huấn luyện viên</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Có mặt</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Đi trễ</th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">Vắng</th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Tỷ lệ có mặt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {attendanceReport.byClass.length === 0 && (
                            <tr>
                              <td colSpan={7} className="px-4 py-6 text-center text-text-muted">
                                Không có dữ liệu điểm danh phù hợp với bộ lọc.
                              </td>
                            </tr>
                          )}
                          {pageRows.map((row) => (
                            <tr key={row.classId} data-testid="report-attendance-row" className="transition-colors hover:bg-white/[0.03]">
                              <td className="min-w-[180px] px-4 py-3 font-medium text-text-primary">
                                {row.className}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                                {row.sportName ?? '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                                {row.coachName ?? '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-emerald-400">
                                {row.presentCount}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-amber-400">
                                {row.lateCount}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-rose-400">
                                {row.absentCount}
                              </td>
                              <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-text-primary">
                                {row.attendanceRatePct.toFixed(1)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </PaginatedRows>
              </div>
            </section>
          </motion.div>
        )}

        {/* Outside the report blocks above: they unmount on every report reload, which would reset the filters and the page. */}
        {activeTab === 'revenue' && (
          <RefundHistoryPanel description="Các khoản hoàn tiền đã được ghi nhận. Bộ lọc ngày ở đây tính theo ngày chuyển tiền hoàn và độc lập với kỳ báo cáo phía trên." />
        )}
      </div>
    </Layout>
  )
}
