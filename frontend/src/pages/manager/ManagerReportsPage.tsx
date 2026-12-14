import { useCallback, useEffect, useMemo, useState } from 'react'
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
import {
  exportReportFileApi,
  getAttendanceReportApi,
  getClassesReportApi,
  getMembersReportApi,
  getRevenueReportApi,
} from '@/features/reporting/api/managerApi'
import {
  ClassOccupancyChart,
  RevenueActivityChart,
  RevenueMixDonut,
} from '@/features/reporting/components/ManagerAnalyticsCharts'
import type {
  AttendanceReportDto,
  ClassesReportDto,
  MembersReportDto,
  ReportExportFormat,
  ReportTabType,
  RevenueGroupBy,
  RevenueReportDto,
} from '@/features/reporting/types/manager.types'
import { ManagerPortalLayout } from '@/layouts/DashboardLayout/ManagerPortalLayout'
import { formatVnd } from '@/utils/currency'
import { firstDayOfMonthIsoVn, todayIsoVn } from '@/utils/date'
import { formatClassStatusVn } from '@/utils/enumLabels'

export interface ManagerReportsPageProps {
  initialTab?: ReportTabType
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const REPORT_TABS: Array<{ id: ReportTabType; label: string; title: string }> = [
  { id: 'members', label: 'Thành viên', title: 'Báo cáo Thành viên & Check-in' },
  { id: 'classes', label: 'Lớp học', title: 'Báo cáo lớp học' },
  { id: 'revenue', label: 'Doanh thu', title: 'Báo cáo Doanh thu & Tiền mặt' },
  { id: 'attendance', label: 'Điểm danh', title: 'Báo cáo Điểm danh theo lớp' },
]

function getDefaultRange(): { fromDate: string; toDate: string } {
  return {
    fromDate: firstDayOfMonthIsoVn(),
    toDate: todayIsoVn(),
  }
}

function validateDateRange(fromDate: string, toDate: string): string | null {
  if (!fromDate || !toDate) return 'Vui lòng chọn đầy đủ khoảng thời gian.'
  if (fromDate > toDate) return 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.'
  const diffMs = new Date(toDate).getTime() - new Date(fromDate).getTime()
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays > 366) return 'Khoảng thời gian báo cáo tối đa 366 ngày.'
  return null
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ManagerReportsPage({
  initialTab = 'members',
  onNavigate,
  onLoggedOut,
}: ManagerReportsPageProps) {
  const defaults = getDefaultRange()
  const [activeTab, setActiveTab] = useState<ReportTabType>(initialTab)
  const [fromDate, setFromDate] = useState(defaults.fromDate)
  const [toDate, setToDate] = useState(defaults.toDate)
  const [membershipStatus, setMembershipStatus] = useState('')
  const [revenueGroupBy, setRevenueGroupBy] = useState<RevenueGroupBy>('day')
  const [classFilterId, setClassFilterId] = useState('')

  const [membersReport, setMembersReport] = useState<MembersReportDto | null>(null)
  const [classesReport, setClassesReport] = useState<ClassesReportDto | null>(null)
  const [revenueReport, setRevenueReport] = useState<RevenueReportDto | null>(null)
  const [attendanceReport, setAttendanceReport] = useState<AttendanceReportDto | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [exportingFormat, setExportingFormat] = useState<ReportExportFormat | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null)

  const loadCurrentTab = useCallback(
    async (signal?: AbortSignal) => {
      const validationError = validateDateRange(fromDate, toDate)
      if (validationError) {
        setErrorMsg(validationError)
        return
      }
      setIsLoading(true)
      setErrorMsg(null)
      try {
        if (activeTab === 'members') {
          const data = await getMembersReportApi({ fromDate, toDate, status: membershipStatus || undefined }, signal)
          if (!signal?.aborted) setMembersReport(data)
        } else if (activeTab === 'classes') {
          const data = await getClassesReportApi({ fromDate, toDate }, signal)
          if (!signal?.aborted) setClassesReport(data)
        } else if (activeTab === 'revenue') {
          const data = await getRevenueReportApi(
            { fromDate, toDate, groupBy: revenueGroupBy },
            signal,
          )
          if (!signal?.aborted) setRevenueReport(data)
        } else {
          const data = await getAttendanceReportApi(
            { fromDate, toDate, classId: classFilterId || undefined },
            signal,
          )
          if (!signal?.aborted) setAttendanceReport(data)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải báo cáo lúc này.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [activeTab, fromDate, toDate, revenueGroupBy, classFilterId, membershipStatus],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadCurrentTab(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadCurrentTab])

  const exportRows = useMemo<Array<Record<string, string | number>>>(() => {
    if (activeTab === 'members' && membersReport) {
      return membersReport.dailyTrend.map((d) => ({
        Ngay: d.date,
        ThanhVienMoi: d.newMembers,
        LuotCheckIn: d.checkIns,
      }))
    }
    if (activeTab === 'classes' && classesReport) {
      return classesReport.classes.map((c) => ({
        Lop: c.className,
        Mon: c.sportName,
        HLV: c.coachName,
        SiSo: `${c.enrolledCount}/${c.maxStudents}`,
        LapDayPct: c.fillRatePct,
        DiemLop: c.avgClassRating ?? 'Chưa có',
      }))
    }
    if (activeTab === 'revenue' && revenueReport) {
      return revenueReport.series.map((s) => ({
        Ky: s.label,
        DoanhThuGopVnd: s.grossVnd,
        HoanTienVnd: s.refundedVnd,
        DoanhThuThuanVnd: s.netVnd,
      }))
    }
    if (activeTab === 'attendance' && attendanceReport) {
      return attendanceReport.byClass.map((a) => ({
        Lop: a.className,
        Mon: a.sportName,
        CoMat: a.presentCount,
        DiTre: a.lateCount,
        Vang: a.absentCount,
        TyLeCoMatPct: a.attendanceRatePct,
      }))
    }
    return []
  }, [activeTab, membersReport, classesReport, revenueReport, attendanceReport])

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

  const hasExportData = exportRows.length > 0

  const handleExport = async (format: ReportExportFormat) => {
    const validationError = validateDateRange(fromDate, toDate)
    if (validationError) {
      setErrorMsg(validationError)
      return
    }
    if (!hasExportData) {
      setErrorMsg('Không có dữ liệu để xuất báo cáo trong khoảng thời gian đã chọn.')
      return
    }
    setExportingFormat(format)
    setErrorMsg(null)
    setExportSuccessMsg(null)
    try {
      const result = await exportReportFileApi(activeTab, format, { fromDate, toDate, groupBy: activeTab === 'revenue' ? revenueGroupBy : undefined, classId: activeTab === 'attendance' ? classFilterId || undefined : undefined, status: activeTab === 'members' ? membershipStatus || undefined : undefined })
      const downloadFilename =
        result.filename || `kinetra-report-${activeTab}-${fromDate}_${toDate}.${format}`
      triggerBrowserDownload(result.blob, downloadFilename)
      setExportSuccessMsg(`Đã xuất tệp ${downloadFilename} thành công.`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Xuất báo cáo thất bại.')
    } finally {
      setExportingFormat(null)
    }
  }

  return (
    <ManagerPortalLayout
      activeNav="reports"
      title="Báo Cáo"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      headerAction={
        <div className="flex flex-wrap items-center gap-[10px]">
          <Button
            type="button"
            variant="secondary"
            disabled={isLoading || exportRows.length === 0 || exportingFormat !== null}
            isLoading={exportingFormat === 'xlsx'}
            loadingText="Đang xuất Excel..."
            onClick={() => {
              void handleExport('xlsx')
            }}
          >
            Xuất Excel (.xlsx)
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={isLoading || exportRows.length === 0 || exportingFormat !== null}
            isLoading={exportingFormat === 'pdf'}
            loadingText="Đang xuất PDF..."
            onClick={() => {
              void handleExport('pdf')
            }}
          >
            Xuất PDF (.pdf)
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-[20px]">
        {/* Tabs + Shared Filter Bar */}
        <div className="flex flex-wrap items-end justify-between gap-[14px] rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[16px] backdrop-blur-md">
          <div className="flex flex-wrap gap-[8px]" role="tablist" aria-label="Nhóm báo cáo">
            {REPORT_TABS.map((tab) => {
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

          <div className="flex flex-wrap items-end gap-[10px]">
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Từ ngày</span>
              <DatePicker
 
 value={fromDate}
 onChange={(e) => setFromDate(e.target.value)}
 className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
 />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đến ngày</span>
              <DatePicker
 
 value={toDate}
 onChange={(e) => setToDate(e.target.value)}
 className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
 />
            </label>

            {activeTab === 'members' && (
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Trạng thái gói</span>
                <Select
                  value={membershipStatus}
                  onChange={(e) => setMembershipStatus(e.target.value)}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="">Tất cả</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="PENDING_START">Chờ bắt đầu</option>
                  <option value="EXPIRED">Hết hạn</option>
                </Select>
              </label>
            )}
            {activeTab === 'revenue' && (
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Nhóm theo</span>
                <Select
                  value={revenueGroupBy}
                  onChange={(e) => setRevenueGroupBy(e.target.value as RevenueGroupBy)}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="day">Theo ngày</option>
                  <option value="month">Theo tháng</option>
                </Select>
              </label>
            )}

            {activeTab === 'attendance' && (
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Mã lớp (tùy chọn)</span>
                <input
                  type="text"
                  placeholder="Tất cả lớp"
                  value={classFilterId}
                  onChange={(e) => setClassFilterId(e.target.value)}
                  className="h-[36px] w-[120px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>
            )}

            <Button
              type="button"
              variant="secondary"
              isLoading={isLoading}
              loadingText="Đang lọc..."
              onClick={() => {
                void loadCurrentTab()
              }}
            >
              Áp dụng
            </Button>
          </div>
        </div>

        {errorMsg && <InlineBanner variant="error" title="Lỗi báo cáo" description={errorMsg} />}
        {exportSuccessMsg && (
          <InlineBanner variant="success" title="Xuất tệp thành công" description={exportSuccessMsg} />
        )}

        {isLoading && (
          <div className="flex flex-col gap-[20px]">
            <KpiGridSkeleton count={4} />
            <TableCardSkeleton columns={5} rows={4} label="Đang tải báo cáo..." />
          </div>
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
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-sans text-[13px]">
                    <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Mã HV</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Học viên</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Gói thành viên</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Ngày hết hạn</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Còn lại</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {membersReport.expiringMemberships.map((m) => (
                        <tr key={m.memberCode} className="transition-colors hover:bg-white/[0.03]">
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-text-secondary">
                            {m.memberCode}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">
                            {m.memberName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-text-secondary">{m.planName}</td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">{m.endDate}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-amber-400">
                            {m.daysLeft} ngày
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
                Sĩ số và đánh giá từng lớp
              </h3>
              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-sans text-[13px]">
                    <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Lớp học</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Môn / HLV</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Trạng thái</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Sĩ số</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Lấp đầy</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Điểm lớp / HLV</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {classesReport.classes.map((cls) => (
                        <tr key={cls.classId} className="transition-colors hover:bg-white/[0.03]">
                          <td className="min-w-[180px] px-4 py-3 font-medium text-text-primary">
                            {cls.className}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                            {cls.sportName} · {cls.coachName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="rounded-full bg-bg-elevated px-[8px] py-[2px] text-[11px] font-semibold text-text-secondary">
                              {formatClassStatusVn(cls.status)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-primary">
                            {cls.enrolledCount}/{cls.maxStudents}
                          </td>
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
                            {cls.avgClassRating ? `${cls.avgClassRating.toFixed(1)}★` : '—'} /{' '}
                            {cls.avgCoachRating ? `${cls.avgCoachRating.toFixed(1)}★` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {classesReport.missingResultSessions.length > 0 && (
              <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
                <h3 className="mb-[12px] font-display text-[17px] font-bold tracking-[-0.01em] text-amber-400">
                  Buổi học đã qua chưa ghi kết quả
                </h3>
                <ul className="divide-y divide-white/[0.06] font-sans text-[13px]">
                  {classesReport.missingResultSessions.map((ses) => (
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
                          revenueReport.byMembershipPlan.map((row) => (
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
                </div>
              </section>

              <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
                <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                  Doanh thu lớp học theo Bộ môn
                </h3>
                <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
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
                          revenueReport.bySport.map((row) => (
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
                </div>
              </section>
            </div>

            {/* Cash by Collector Table */}
            <section className="rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[20px] backdrop-blur-md">
              <h3 className="mb-[14px] font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Đối soát tiền mặt theo người thu
              </h3>
              <div className="overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#0a0a0d]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-sans text-[13px]">
                    <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Ngày</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Nhân viên thu</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Số giao dịch</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Tổng tiền mặt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {revenueReport.cashByCollector.map((row, idx) => (
                        <tr key={`${row.date}-${row.collectorName}-${idx}`} className="transition-colors hover:bg-white/[0.03]">
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">{row.date}</td>
                          <td className="whitespace-nowrap px-4 py-3 font-medium text-text-primary">
                            {row.collectorName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 tabular-nums text-text-secondary">
                            {row.transactionCount ?? '—'}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-text-primary">
                            {formatVnd(row.cashAmountVnd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left font-sans text-[13px]">
                    <thead className="border-b border-white/[0.08] bg-[#141414] text-[12px] font-medium text-[#8a8a8a]">
                      <tr>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Lớp học</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Môn / HLV</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Có mặt</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Đi trễ</th>
                        <th className="whitespace-nowrap px-4 py-3 font-medium">Vắng</th>
                        <th className="whitespace-nowrap px-4 py-3 text-right font-medium">Tỷ lệ có mặt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {attendanceReport.byClass.map((row) => (
                        <tr key={row.classId} className="transition-colors hover:bg-white/[0.03]">
                          <td className="min-w-[180px] px-4 py-3 font-medium text-text-primary">
                            {row.className}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-text-secondary">
                            {row.sportName} · {row.coachName}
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
              </div>
            </section>
          </motion.div>
        )}

        {/* Outside the report blocks above: they unmount on every report reload, which would reset the filters and the page. */}
        {activeTab === 'revenue' && (
          <RefundHistoryPanel description="Các khoản hoàn tiền đã được ghi nhận. Bộ lọc ngày ở đây tính theo ngày chuyển tiền hoàn và độc lập với kỳ báo cáo phía trên." />
        )}
      </div>
    </ManagerPortalLayout>
  )
}
