import { SurfaceCard } from '@/components/ui/SurfaceCard'
import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  Cell,
  BarChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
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
  while (cursor <= toDate) {
    dates.push(cursor)
    cursor = addDaysIso(cursor, 1)
  }
  return dates
}

export interface RevenueActivityChartProps {
  fromDate: string
  toDate: string
  revenue: RevenueReportDto | null
  members: MembersReportDto | null
  mode: 'revenue' | 'activity'
  groupBy?: string
  onModeChange?: (mode: 'revenue' | 'activity') => void
}

export function RevenueActivityChart({
  fromDate,
  toDate,
  revenue,
  members,
  mode,
  groupBy,
  onModeChange,
}: RevenueActivityChartProps) {
  const chartData = useMemo(() => {
    const monthly = mode === 'revenue' && groupBy === 'month'
    const days = buildDateAxis(fromDate, toDate)
    const axis = monthly ? [...new Set(days.map(day => day.slice(0, 7)))] : days
    const revMap = new Map(
      (revenue?.series ?? []).map((item) => [item.label.slice(0, monthly ? 7 : 10), item]),
    )
    const memMap = new Map(
      (members?.dailyTrend ?? []).map((item) => [item.date.slice(0, 10), item]),
    )

    return axis.map((iso) => {
      const r = revMap.get(iso)
      const m = memMap.get(iso)
      return {
        iso,
        label: monthly ? iso.split('-').reverse().join('/') : formatShortDate(iso),
        netVnd: r?.netVnd ?? 0,
        grossVnd: r?.grossVnd ?? 0,
        refundedVnd: r?.refundedVnd ?? 0,
        checkIns: m?.checkIns ?? 0,
        newMembers: m?.newMembers ?? 0,
      }
    })
  }, [fromDate, toDate, revenue, members, mode, groupBy])

  return (
    <section className="flex h-full min-w-0 flex-col rounded-[8px] border border-white/[0.08] bg-[#0e0e12]/90 p-[22px] backdrop-blur-md">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-[16px]">
        <div className="min-w-0">
          <h2 className="text-section-heading font-semibold text-text-primary">
            {mode === 'revenue' ? `Doanh thu thuần theo ${groupBy === 'month' ? 'tháng' : 'ngày'}` : 'Lượt vào & hội viên mới'}
          </h2>
          {onModeChange && mode === 'revenue' && revenue && (
            <p className="mt-1 text-sm tabular-nums text-text-secondary">
              {formatSignedVnd(revenue.netRevenueVnd)}
            </p>
          )}
          {onModeChange && mode === 'activity' && members && (
            <p className="mt-1 text-sm tabular-nums text-text-secondary">
              {members.totalCheckIns} lượt vào · {members.totalNewMembers} hội viên mới
            </p>
          )}
        </div>

        {onModeChange && (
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
        )}
      </div>

      <div className="relative mt-[18px] min-h-[270px] w-full min-w-0 flex-1">
        <div className="absolute inset-0">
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
      </div>
    </section>
  )
}

export function RevenueComparison({ revenue }: { revenue: RevenueReportDto | null }) {
  const sources = revenue?.netBySource
  const groups = sources && [
    { label: 'Theo sản phẩm', rows: [
      { name: 'Gói hội viên', value: sources.membership },
      { name: 'Lớp học trọn khóa', value: sources.classes },
    ] },
    { label: 'Theo thanh toán', rows: [
      { name: 'VietQR', value: sources.vietQr },
      { name: 'Tiền mặt', value: sources.cash },
    ] },
  ]
  // One shared scale so columns of both groups stay comparable; exact amounts are printed on every column.
  const values = (groups ?? []).flatMap(({ rows }) => rows.map(({ value }) => value))
  const domain: [number, number] = [Math.min(0, ...values), Math.max(1, ...values)]

  return (
    <SurfaceCard className="h-full">
      <h2 className="text-section-heading font-semibold text-text-primary">Nguồn doanh thu thuần</h2>
      {revenue && <p className="mt-1 text-sm text-text-secondary">Tổng thuần <strong className="tabular-nums text-text-primary">{formatSignedVnd(revenue.netRevenueVnd)}</strong></p>}
      {groups ? groups.map(({ label, rows }) => (
        <div key={label} className="mt-4 border-t border-border-divider pt-3">
          <h3 className="mb-1 text-xs font-semibold text-text-muted">{label}</h3>
          <div role="img" aria-label={`${label}: ${rows.map(({ name, value }) => `${name} ${formatSignedVnd(value)}`).join(', ')}`}
            className="h-[170px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 26, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#d4d4d8', fontSize: 12 }} />
                <YAxis hide domain={domain} />
                {domain[0] < 0 && <ReferenceLine y={0} stroke="rgba(255,255,255,0.25)" />}
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const row = payload[0].payload as (typeof rows)[number]
                    return (
                      <div className="rounded-[6px] border border-white/[0.12] bg-[#111116]/95 px-3.5 py-2.5 font-sans text-[12px] shadow-2xl">
                        <p className="font-semibold text-text-primary">{row.name}</p>
                        <p className="mt-1 tabular-nums text-text-secondary">{formatSignedVnd(row.value)}</p>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="value" maxBarSize={72} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {rows.map((row) => <Cell key={row.name} fill={row.value < 0 ? '#f04747' : '#ff7a00'} />)}
                  <LabelList
                    dataKey="value"
                    content={(props) => {
                      const { x, y, width, height, value } = props as { x: number; y: number; width: number; height: number; value: number }
                      const negative = value < 0
                      const top = Math.min(y, y + height)
                      const bottom = Math.max(y, y + height)
                      return (
                        <text x={x + width / 2} y={negative ? bottom + 16 : top - 8} textAnchor="middle"
                          className="fill-text-primary text-[12px] font-semibold tabular-nums">
                          {formatSignedVnd(value)}
                        </text>
                      )
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )) : <p className="mt-4 text-sm text-text-muted">Chưa có dữ liệu theo nguồn thu.</p>}
    </SurfaceCard>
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
        <h2 className="text-section-heading font-semibold text-text-primary">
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
