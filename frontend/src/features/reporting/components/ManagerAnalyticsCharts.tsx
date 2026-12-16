import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  ClassesReportDto,
  MembersReportDto,
  RevenueReportDto,
} from '@/features/reporting/types/manager.types'
import { addDaysIso } from '@/utils/date'
import { formatSignedVnd } from '@/utils/currency'

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-')
  if (parts.length !== 3) return isoDate
  return `${parts[2]}/${parts[1]}`
}

function formatCompactVnd(value: number): string {
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.', ',')} tỷ`
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',')} tr`
  if (abs >= 1_000) return `${Math.round(value / 1_000)}k`
  return String(value)
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/

function buildDateAxis(fromDate: string, toDate: string): string[] {
  if (!DATE_ONLY_RE.test(fromDate) || !DATE_ONLY_RE.test(toDate) || fromDate > toDate) {
    return []
  }
  const dates: string[] = []
  let cursor = fromDate
  let guard = 0
  while (cursor <= toDate && guard < 90) {
    dates.push(cursor)
    cursor = addDaysIso(cursor, 1)
    guard += 1
  }
  return dates
}

export interface RevenueActivityChartProps {
  fromDate: string
  toDate: string
  revenue: RevenueReportDto | null
  members: MembersReportDto | null
  mode: 'revenue' | 'activity'
  onModeChange: (mode: 'revenue' | 'activity') => void
}

export function RevenueActivityChart({
  fromDate,
  toDate,
  revenue,
  members,
  mode,
  onModeChange,
}: RevenueActivityChartProps) {
  const chartData = useMemo(() => {
    const axis = buildDateAxis(fromDate, toDate)
    const revMap = new Map(
      (revenue?.series ?? []).map((item) => [item.label.slice(0, 10), item]),
    )
    const memMap = new Map(
      (members?.dailyTrend ?? []).map((item) => [item.date.slice(0, 10), item]),
    )

    return axis.map((iso) => {
      const r = revMap.get(iso)
      const m = memMap.get(iso)
      return {
        iso,
        label: formatShortDate(iso),
        netVnd: r?.netVnd ?? 0,
        grossVnd: r?.grossVnd ?? 0,
        refundedVnd: r?.refundedVnd ?? 0,
        checkIns: m?.checkIns ?? 0,
        newMembers: m?.newMembers ?? 0,
      }
    })
  }, [fromDate, toDate, revenue, members])

  const totalRangeRevenue = revenue?.netRevenueVnd ?? 0
  const totalRangeCheckIns = members?.totalCheckIns ?? 0
  const totalRangeNewMembers = members?.totalNewMembers ?? 0

  return (
    <section className="flex min-w-0 flex-col rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-[16px]">
        <div className="min-w-0">
          <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
            {mode === 'revenue' ? 'Doanh thu thuần theo ngày' : 'Lượt vào & hội viên mới'}
          </h2>
          <p className="mt-1 font-sans text-[13px] tabular-nums text-text-muted">
            {mode === 'revenue' ? (
              <>
                Thu thuần:{' '}
                <span className="font-semibold text-text-primary">
                  {revenue ? formatSignedVnd(totalRangeRevenue) : '—'}
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold text-text-primary">{totalRangeCheckIns}</span> lượt
                vào ·{' '}
                <span className="font-semibold text-brand-orange">{totalRangeNewMembers}</span> hội
                viên mới
              </>
            )}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chế độ biểu đồ chính"
          className="inline-flex rounded-[4px] border border-white/[0.08] bg-[#08080a] p-[3px]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'revenue'}
            onClick={() => onModeChange('revenue')}
            className={`cursor-pointer rounded-[3px] px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              mode === 'revenue'
                ? 'bg-brand-orange text-[#09090b]'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            Doanh thu
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'activity'}
            onClick={() => onModeChange('activity')}
            className={`cursor-pointer rounded-[3px] px-3 py-1.5 font-sans text-[12px] font-semibold transition-colors ${
              mode === 'activity'
                ? 'bg-brand-orange text-[#09090b]'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            Hoạt động
          </button>
        </div>
      </div>

      <div className="mt-[18px] h-[270px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {mode === 'revenue' ? (
            <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="kinetraRevenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ff7a00" stopOpacity={0.34} />
                  <stop offset="85%" stopColor="#ff7a00" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                minTickGap={24}
                tick={{ fill: '#71717a', fontSize: 11 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                width={58}
                domain={[0, 'auto']}
                tickFormatter={formatCompactVnd}
                tick={{ fill: '#71717a', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ stroke: 'rgba(255,122,0,0.35)', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null
                  const row = payload[0].payload as (typeof chartData)[number]
                  return (
                    <div className="rounded-[6px] border border-white/[0.12] bg-[#111116]/95 px-3.5 py-2.5 font-sans text-[12px] shadow-2xl backdrop-blur-md">
                      <p className="font-semibold text-text-primary">Ngày {row.label}</p>
                      <div className="mt-1.5 space-y-1 tabular-nums">
                        <p className="flex items-center justify-between gap-5 text-text-secondary">
                          <span>Doanh thu thuần</span>
                          <span className="font-semibold text-brand-orange">
                            {formatSignedVnd(row.netVnd)}
                          </span>
                        </p>
                        {row.refundedVnd > 0 && (
                          <p className="flex items-center justify-between gap-5 text-text-muted">
                            <span>Hoàn tiền</span>
                            <span className="text-rose-400">-{formatSignedVnd(row.refundedVnd)}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )
                }}
              />
              <Area
                type="monotone"
                dataKey="netVnd"
                stroke="#ff7a00"
                strokeWidth={2}
                animationDuration={650}
                fill="url(#kinetraRevenueFill)"
                activeDot={{ r: 4.5, fill: '#ff7a00', stroke: '#0e0e12', strokeWidth: 2 }}
              />
            </AreaChart>
          ) : (
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={3}>
              <CartesianGrid
                stroke="rgba(255,255,255,0.06)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                minTickGap={24}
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
                  const row = payload[0].payload as (typeof chartData)[number]
                  return (
                    <div className="rounded-[6px] border border-white/[0.12] bg-[#111116]/95 px-3.5 py-2.5 font-sans text-[12px] shadow-2xl backdrop-blur-md">
                      <p className="font-semibold text-text-primary">Ngày {row.label}</p>
                      <div className="mt-1.5 space-y-1 tabular-nums">
                        <p className="flex items-center justify-between gap-5 text-text-secondary">
                          <span>Lượt check-in</span>
                          <span className="font-semibold text-text-primary">{row.checkIns}</span>
                        </p>
                        <p className="flex items-center justify-between gap-5 text-text-secondary">
                          <span>Hội viên mới</span>
                          <span className="font-semibold text-brand-orange">{row.newMembers}</span>
                        </p>
                      </div>
                    </div>
                  )
                }}
              />
              <Bar
                dataKey="checkIns"
                name="Check-in"
                fill="#e4e4e7"
                radius={[3, 3, 0, 0]}
                maxBarSize={18}
              />
              <Bar
                dataKey="newMembers"
                name="Hội viên mới"
                fill="#ff7a00"
                radius={[3, 3, 0, 0]}
                maxBarSize={18}
              />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  )
}

export interface RevenueMixDonutProps {
  revenue: RevenueReportDto | null
}

export function RevenueMixDonut({ revenue }: RevenueMixDonutProps) {
  const sources = revenue?.netBySource
  const membershipVnd = sources?.membership ?? 0
  const classVnd = sources?.classes ?? 0
  const vietQrVnd = sources?.vietQr ?? 0
  const cashVnd = sources?.cash ?? 0
  const total = revenue?.netRevenueVnd ?? 0
  // Negative balances cannot be represented as shares of a circle.
  const showPie = total > 0 && membershipVnd >= 0 && classVnd >= 0 && membershipVnd + classVnd === total
  const showMethod = total > 0 && cashVnd >= 0 && vietQrVnd >= 0 && cashVnd + vietQrVnd === total

  const pieData = useMemo(() => {
    if (!showPie) {
      return [{ name: 'Chưa có dữ liệu', value: 1, color: '#27272a' }]
    }
    return [
      { name: 'Gói hội viên', value: membershipVnd, color: '#ff7a00' },
      { name: 'Lớp học trọn khóa', value: classVnd, color: '#e4e4e7' },
    ]
  }, [membershipVnd, classVnd, showPie])

  const membershipPct = showPie ? Math.round((membershipVnd / total) * 100) : 0
  const classPct = showPie ? 100 - membershipPct : 0
  const vietQrPct = showMethod ? Math.round((vietQrVnd / total) * 100) : 0
  const cashPct = showMethod ? 100 - vietQrPct : 0

  return (
    <section className="flex min-w-0 flex-col justify-between rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md">
      <div className="border-b border-white/[0.07] pb-[14px]">
        <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
          Nguồn doanh thu thuần
        </h2>
      </div>

      <div className="relative my-2 flex h-[176px] items-center justify-center">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              startAngle={90}
              endAngle={-270}
              innerRadius={58}
              outerRadius={74}
              paddingAngle={showPie ? 3 : 0}
              animationDuration={650}
              stroke="none"
            >
              {pieData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            {showPie && (
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null
                  const item = payload[0].payload as { name: string; value: number }
                  return (
                    <div className="rounded-[6px] border border-white/[0.12] bg-[#111116]/95 px-3 py-2 font-sans text-[12px] shadow-2xl">
                      <p className="text-text-secondary">{item.name}</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-text-primary">
                        {formatSignedVnd(item.value)}
                      </p>
                    </div>
                  )
                }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-sans text-[11px] text-text-muted">Thu thuần</span>
          <span className="mt-0.5 max-w-[110px] font-display text-[13px] font-bold tabular-nums text-text-primary">
            {revenue ? formatSignedVnd(total) : '—'}
          </span>
        </div>
      </div>

      <div className="space-y-3 border-t border-white/[0.07] pt-[14px]">
        <div className="space-y-2 font-sans text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-text-secondary">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-brand-orange" />
              Gói hội viên
            </span>
            <span className="font-semibold tabular-nums text-text-primary">
              {sources ? formatSignedVnd(membershipVnd) : '—'}{' '}
              {showPie && <span className="font-normal text-text-muted">({membershipPct}%)</span>}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-text-secondary">
              <span className="h-2.5 w-2.5 rounded-[2px] bg-zinc-200" />
              Lớp học trọn khóa
            </span>
            <span className="font-semibold tabular-nums text-text-primary">
              {sources ? formatSignedVnd(classVnd) : '—'}{' '}
              {showPie && <span className="font-normal text-text-muted">({classPct}%)</span>}
            </span>
          </div>
        </div>

        <div className="border-t border-white/[0.06] pt-3">
          <div className="flex items-center justify-between font-sans text-[11px] text-text-muted">
            <span>VietQR {showMethod ? `${vietQrPct}%` : sources ? formatSignedVnd(vietQrVnd) : '—'}</span>
            <span>Tiền mặt {showMethod ? `${cashPct}%` : sources ? formatSignedVnd(cashVnd) : '—'}</span>
          </div>
          <div className="mt-1.5 flex h-[6px] w-full overflow-hidden rounded-full bg-white/[0.06]">
            {showMethod ? (
              <>
                <div
                  className="h-full bg-brand-orange transition-all duration-500"
                  style={{ width: `${vietQrPct}%` }}
                />
                <div
                  className="h-full bg-zinc-400 transition-all duration-500"
                  style={{ width: `${cashPct}%` }}
                />
              </>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

export interface ClassOccupancyChartProps {
  classesReport: ClassesReportDto | null
  onOpenReports: () => void
  onOpenClass: (classId: number) => void
}

export function ClassOccupancyChart({
  classesReport,
  onOpenReports,
  onOpenClass,
}: ClassOccupancyChartProps) {
  const rows = useMemo(() => {
    const list = classesReport?.classes ?? []
    return [...list]
      .sort((a, b) => b.fillRatePct - a.fillRatePct)
      .slice(0, 6)
      .map((c) => ({
        classId: c.classId,
        name: c.className.length > 26 ? `${c.className.slice(0, 24)}…` : c.className,
        fullName: c.className,
        enrolled: c.enrolledCount,
        capacity: c.maxStudents,
        fillPct: Math.round(c.fillRatePct * 10) / 10,
        isLow: c.isLowEnrollment,
      }))
  }, [classesReport])

  return (
    <section className="flex min-w-0 flex-col rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-[14px]">
        <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
          Sĩ số từng lớp
        </h2>
        <button
          type="button"
          onClick={onOpenReports}
          className="cursor-pointer font-sans text-[12px] font-semibold text-brand-orange transition-colors hover:text-[#ff9433]"
        >
          Xem tất cả
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-12 font-sans text-[13px] text-text-muted">
          Chưa có dữ liệu lớp học trong khoảng thời gian này.
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          <div className="w-full min-w-0" style={{ height: `${Math.max(130, rows.length * 46)}px` }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fill: '#71717a', fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={185}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#d4d4d8', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null
                    const row = payload[0].payload as (typeof rows)[number]
                    return (
                      <div className="rounded-[6px] border border-white/[0.12] bg-[#111116]/95 px-3.5 py-2.5 font-sans text-[12px] shadow-2xl">
                        <p className="font-semibold text-text-primary">{row.fullName}</p>
                        <p className="mt-1 tabular-nums text-text-secondary">
                          Sĩ số:{' '}
                          <span className="font-semibold text-text-primary">
                            {row.enrolled}/{row.capacity}
                          </span>{' '}
                          ({row.fillPct}%)
                        </p>
                      </div>
                    )
                  }}
                />
                <Bar
                  dataKey="fillPct"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                  background={{ fill: 'rgba(255,255,255,0.05)', radius: 4 }}
                  onClick={(entry) => {
                    const id = (entry as unknown as { classId?: number }).classId
                    if (typeof id === 'number') onOpenClass(id)
                  }}
                  className="cursor-pointer"
                >
                  {rows.map((row) => (
                    <Cell key={row.classId} fill={row.isLow ? '#f43f5e' : '#ff7a00'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  )
}
