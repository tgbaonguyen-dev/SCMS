import { useCallback, useEffect, useMemo, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  exportReportFileApi,
  getAttendanceReportApi,
  getClassesReportApi,
  getMembersReportApi,
  getRevenueReportApi,
} from '@/features/reporting/api/managerApi'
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

export interface ManagerReportsPageProps {
  initialTab?: ReportTabType
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const REPORT_TABS: Array<{ id: ReportTabType; label: string; title: string }> = [
  { id: 'members', label: 'Thành viên', title: 'Báo cáo Thành viên & Check-in' },
  { id: 'classes', label: 'Lớp học', title: 'Báo cáo Lớp học & Tỷ lệ lấp đầy' },
  { id: 'revenue', label: 'Doanh thu', title: 'Báo cáo Doanh thu & Tiền mặt' },
  { id: 'attendance', label: 'Điểm danh', title: 'Báo cáo Điểm danh theo lớp' },
]

function getDefaultRange(): { fromDate: string; toDate: string } {
  const now = new Date()
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1)
  return {
    fromDate: firstDay.toISOString().slice(0, 10),
    toDate: now.toISOString().slice(0, 10),
  }
}

function validateDateRange(fromDate: string, toDate: string): string | null {
  if (!fromDate || !toDate) return 'Vui lòng chọn đầy đủ khoảng thời gian.'
  if (fromDate > toDate) return 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.'
  const diffMs = new Date(toDate).getTime() - new Date(fromDate).getTime()
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays > 366) return 'Khoảng thời gian báo cáo tối đa 366 ngày (UC39).'
  return null
}

function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value))} đ`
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
      badgeText="G15 · BÁO CÁO & XUẤT TỆP (UC39)"
      title="Báo cáo hoạt động trung tâm"
      subtitle="Phân tích chi tiết theo 4 nhóm: Thành viên, Lớp học, Doanh thu và Điểm danh. Hỗ trợ lọc theo khoảng ngày (tối đa 366 ngày) và xuất tệp Excel (.xlsx) / PDF (.pdf)."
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
        <div className="flex flex-wrap items-end justify-between gap-[14px] rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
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
                  className={`rounded-[6px] px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-brand-orange text-white'
                      : 'border border-border-default bg-bg-elevated text-text-secondary hover:text-text-primary'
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
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
              <span>Đến ngày</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>

            {activeTab === 'members' && (
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Trạng thái gói</span>
                <select
                  value={membershipStatus}
                  onChange={(e) => setMembershipStatus(e.target.value)}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="">Tất cả</option>
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="PENDING_START">Chờ bắt đầu</option>
                  <option value="EXPIRED">Hết hạn</option>
                </select>
              </label>
            )}
            {activeTab === 'revenue' && (
              <label className="flex flex-col gap-[4px] font-sans text-[12px] text-text-secondary">
                <span>Nhóm theo</span>
                <select
                  value={revenueGroupBy}
                  onChange={(e) => setRevenueGroupBy(e.target.value as RevenueGroupBy)}
                  className="h-[36px] rounded-[6px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                >
                  <option value="day">Theo ngày</option>
                  <option value="month">Theo tháng</option>
                </select>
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

        {/* TAB 1: MEMBERS */}
        {activeTab === 'members' && membersReport && (
          <div className="flex flex-col gap-[20px]">
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Thành viên mới</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-text-primary">
                  {membersReport.totalNewMembers}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Gói đang hiệu lực</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-emerald-400">
                  {membersReport.activeMemberships}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Gói sắp hết hạn</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-amber-400">
                  {membersReport.expiringSoonCount}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Tổng lượt check-in</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-brand-orange">
                  {membersReport.totalCheckIns}
                </p>
              </div>
            </div>

            {/* SVG Bar Chart: Daily Check-ins & New Members */}
            <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
              <h3 className="mb-[14px] font-display text-[18px] font-bold uppercase text-text-primary">
                Xu hướng check-in theo ngày
              </h3>
              <div className="flex items-end gap-[12px] overflow-x-auto pt-[12px]">
                {(() => {
                  const maxCheckIn = Math.max(
                    1,
                    ...membersReport.dailyTrend.map((d) => d.checkIns),
                  )
                  return membersReport.dailyTrend.map((d) => {
                    const heightPct = Math.max(12, Math.round((d.checkIns / maxCheckIn) * 140))
                    return (
                      <div
                        key={d.date}
                        className="flex min-w-[72px] flex-1 flex-col items-center gap-[6px]"
                      >
                        <span className="font-sans text-[11px] font-semibold text-text-primary">
                          {d.checkIns}
                        </span>
                        <div
                          className="w-full max-w-[44px] rounded-t-[4px] bg-brand-orange/85 transition-all"
                          style={{ height: `${heightPct}px` }}
                          title={`${d.date}: ${d.checkIns} check-in, ${d.newMembers} TV mới`}
                        />
                        <span className="font-sans text-[11px] text-text-muted">
                          {d.date.slice(5)}
                        </span>
                        <span className="font-sans text-[10px] text-emerald-400">
                          +{d.newMembers} TV
                        </span>
                      </div>
                    )
                  })
                })()}
              </div>
            </div>

            {/* Expiring Memberships Table */}
            <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
              <h3 className="mb-[12px] font-display text-[18px] font-bold uppercase text-text-primary">
                Danh sách gói thành viên sắp hết hạn
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                      <th className="py-[10px] pr-[12px]">Mã HV</th>
                      <th className="py-[10px] px-[10px]">Học viên</th>
                      <th className="py-[10px] px-[10px]">Gói thành viên</th>
                      <th className="py-[10px] px-[10px]">Ngày hết hạn</th>
                      <th className="py-[10px] pl-[10px] text-right">Còn lại</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {membersReport.expiringMemberships.map((m) => (
                      <tr key={m.memberCode}>
                        <td className="py-[10px] pr-[12px] font-mono text-text-secondary">
                          {m.memberCode}
                        </td>
                        <td className="py-[10px] px-[10px] font-medium text-text-primary">
                          {m.memberName}
                        </td>
                        <td className="py-[10px] px-[10px] text-text-secondary">{m.planName}</td>
                        <td className="py-[10px] px-[10px] text-text-secondary">{m.endDate}</td>
                        <td className="py-[10px] pl-[10px] text-right font-semibold text-amber-400">
                          {m.daysLeft} ngày
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CLASSES */}
        {activeTab === 'classes' && classesReport && (
          <div className="flex flex-col gap-[20px]">
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Tổng số lớp</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-text-primary">
                  {classesReport.totalClasses}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Tỷ lệ lấp đầy TB</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-brand-orange">
                  {classesReport.avgFillRatePct.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Lớp dưới sĩ số tối thiểu</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-amber-400">
                  {classesReport.lowEnrollmentCount}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Buổi chưa ghi kết quả</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-rose-400">
                  {classesReport.missingResultSessionsCount}
                </p>
              </div>
            </div>

            <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
              <h3 className="mb-[12px] font-display text-[18px] font-bold uppercase text-text-primary">
                Tỷ lệ lấp đầy & Đánh giá theo lớp
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                      <th className="py-[10px] pr-[12px]">Lớp học</th>
                      <th className="py-[10px] px-[10px]">Môn / HLV</th>
                      <th className="py-[10px] px-[10px]">Trạng thái</th>
                      <th className="py-[10px] px-[10px]">Sĩ số</th>
                      <th className="py-[10px] px-[10px]">Lấp đầy</th>
                      <th className="py-[10px] pl-[10px] text-right">Điểm lớp / HLV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {classesReport.classes.map((cls) => (
                      <tr key={cls.classId}>
                        <td className="py-[12px] pr-[12px] font-medium text-text-primary">
                          {cls.className}
                        </td>
                        <td className="py-[12px] px-[10px] text-text-secondary">
                          {cls.sportName} · {cls.coachName}
                        </td>
                        <td className="py-[12px] px-[10px]">
                          <span className="rounded-full bg-bg-elevated px-[8px] py-[2px] text-[11px] font-semibold text-text-secondary">
                            {cls.status}
                          </span>
                        </td>
                        <td className="py-[12px] px-[10px] text-text-primary">
                          {cls.enrolledCount}/{cls.maxStudents}
                        </td>
                        <td className="py-[12px] px-[10px]">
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
                            <span className="text-[12px] font-semibold text-text-primary">
                              {cls.fillRatePct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-[12px] pl-[10px] text-right text-text-secondary">
                          {cls.avgClassRating ? `${cls.avgClassRating.toFixed(1)}★` : '—'} /{' '}
                          {cls.avgCoachRating ? `${cls.avgCoachRating.toFixed(1)}★` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {classesReport.missingResultSessions.length > 0 && (
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
                <h3 className="mb-[12px] font-display text-[18px] font-bold uppercase text-amber-400">
                  Buổi học đã qua chưa ghi kết quả
                </h3>
                <ul className="divide-y divide-border-default font-sans text-[13px]">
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
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REVENUE */}
        {activeTab === 'revenue' && revenueReport && (
          <div className="flex flex-col gap-[20px]">
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Doanh thu gộp</p>
                <p className="mt-[6px] font-display text-[24px] font-bold text-text-primary">
                  {formatVnd(revenueReport.grossRevenueVnd)}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Đã hoàn tiền</p>
                <p className="mt-[6px] font-display text-[24px] font-bold text-rose-400">
                  -{formatVnd(revenueReport.totalRefundedVnd)}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Doanh thu thuần</p>
                <p className="mt-[6px] font-display text-[24px] font-bold text-emerald-400">
                  {formatVnd(revenueReport.netRevenueVnd)}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">VietQR / Tiền mặt</p>
                <p className="mt-[6px] font-sans text-[13px] font-semibold text-text-primary">
                  QR: {formatVnd(revenueReport.vietQrRevenueVnd)}
                </p>
                <p className="font-sans text-[13px] text-text-secondary">
                  Tiền mặt: {formatVnd(revenueReport.cashRevenueVnd)}
                </p>
              </div>
            </div>

            {/* Revenue Bar Chart */}
            <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
              <h3 className="mb-[14px] font-display text-[18px] font-bold uppercase text-text-primary">
                Biểu đồ doanh thu thuần ({revenueGroupBy === 'day' ? 'theo ngày' : 'theo tháng'})
              </h3>
              <div className="flex items-end gap-[12px] overflow-x-auto pt-[12px]">
                {(() => {
                  const maxNet = Math.max(1, ...revenueReport.series.map((s) => s.netVnd))
                  return revenueReport.series.map((s) => {
                    const heightPx = Math.max(14, Math.round((s.netVnd / maxNet) * 150))
                    return (
                      <div
                        key={s.label}
                        className="flex min-w-[78px] flex-1 flex-col items-center gap-[6px]"
                      >
                        <span className="font-sans text-[11px] font-semibold text-emerald-400">
                          {(s.netVnd / 1_000_000).toFixed(1)}tr
                        </span>
                        <div
                          className="w-full max-w-[44px] rounded-t-[4px] bg-emerald-500/80"
                          style={{ height: `${heightPx}px` }}
                          title={`${s.label}: Thuần ${formatVnd(s.netVnd)} (Hoàn ${formatVnd(s.refundedVnd)})`}
                        />
                        <span className="font-sans text-[11px] text-text-muted">{s.label}</span>
                      </div>
                    )
                  })
                })()}
              </div>
            </div>

            {/* Cash by Collector Table */}
            <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
              <h3 className="mb-[12px] font-display text-[18px] font-bold uppercase text-text-primary">
                Đối soát tiền mặt theo người thu
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                      <th className="py-[10px] pr-[12px]">Ngày</th>
                      <th className="py-[10px] px-[10px]">Nhân viên thu</th>
                      <th className="py-[10px] px-[10px]">Số giao dịch</th>
                      <th className="py-[10px] pl-[10px] text-right">Tổng tiền mặt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {revenueReport.cashByCollector.map((row, idx) => (
                      <tr key={`${row.date}-${row.collectorName}-${idx}`}>
                        <td className="py-[10px] pr-[12px] text-text-secondary">{row.date}</td>
                        <td className="py-[10px] px-[10px] font-medium text-text-primary">
                          {row.collectorName}
                        </td>
                        <td className="py-[10px] px-[10px] text-text-secondary">
                          {row.transactionCount ?? '—'}
                        </td>
                        <td className="py-[10px] pl-[10px] text-right font-semibold text-text-primary">
                          {formatVnd(row.cashAmountVnd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ATTENDANCE */}
        {activeTab === 'attendance' && attendanceReport && (
          <div className="flex flex-col gap-[20px]">
            <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Tỷ lệ có mặt chung</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-emerald-400">
                  {attendanceReport.overallAttendanceRatePct.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Có mặt</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-text-primary">
                  {attendanceReport.totalPresent}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Đi trễ</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-amber-400">
                  {attendanceReport.totalLate}
                </p>
              </div>
              <div className="rounded-[8px] border border-border-default bg-bg-surface p-[16px]">
                <p className="font-sans text-[12px] text-text-muted">Vắng mặt</p>
                <p className="mt-[6px] font-display text-[30px] font-bold text-rose-400">
                  {attendanceReport.totalAbsent}
                </p>
              </div>
            </div>

            <div className="rounded-[8px] border border-border-default bg-bg-surface p-[20px]">
              <h3 className="mb-[12px] font-display text-[18px] font-bold uppercase text-text-primary">
                Chi tiết điểm danh theo từng lớp
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-[13px]">
                  <thead>
                    <tr className="border-b border-border-default text-[11px] uppercase text-text-muted">
                      <th className="py-[10px] pr-[12px]">Lớp học</th>
                      <th className="py-[10px] px-[10px]">Môn / HLV</th>
                      <th className="py-[10px] px-[10px]">Có mặt</th>
                      <th className="py-[10px] px-[10px]">Đi trễ</th>
                      <th className="py-[10px] px-[10px]">Vắng</th>
                      <th className="py-[10px] pl-[10px] text-right">Tỷ lệ có mặt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {attendanceReport.byClass.map((row) => (
                      <tr key={row.classId}>
                        <td className="py-[12px] pr-[12px] font-medium text-text-primary">
                          {row.className}
                        </td>
                        <td className="py-[12px] px-[10px] text-text-secondary">
                          {row.sportName} · {row.coachName}
                        </td>
                        <td className="py-[12px] px-[10px] font-semibold text-emerald-400">
                          {row.presentCount}
                        </td>
                        <td className="py-[12px] px-[10px] font-semibold text-amber-400">
                          {row.lateCount}
                        </td>
                        <td className="py-[12px] px-[10px] font-semibold text-rose-400">
                          {row.absentCount}
                        </td>
                        <td className="py-[12px] pl-[10px] text-right font-semibold text-text-primary">
                          {row.attendanceRatePct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </ManagerPortalLayout>
  )
}
