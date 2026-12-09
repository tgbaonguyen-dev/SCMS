import type { CalendarTheme } from '@/features/scheduling/utils/sportTheme'
import { addDaysIso, formatDateVn, formatWeekdayVn } from '@/utils/date'

/** One block of the week: a session (selectable) or a read-only room closure. */
export interface CalendarEntry {
  key: string
  /** Vietnam calendar day, `YYYY-MM-DD`. */
  dateIso: string
  /** Minutes after midnight, Vietnam time. */
  startMinutes: number
  endMinutes: number
  title: string
  meta: string
  note?: string
  theme: CalendarTheme
  /** Full description for assistive technology. */
  label: string
  cancelled?: boolean
  selected?: boolean
  onSelect?: () => void
}

const PX_PER_HOUR = 36
const GRID_PADDING = 8
const MIN_BLOCK = 48
const MIN_BLOCK_WITH_NOTE = 64
const LANE_WIDTH = 112
const HOURS_SHOWN = { start: 6, end: 22 }

const minHeight = (entry: CalendarEntry) => (entry.note ? MIN_BLOCK_WITH_NOTE : MIN_BLOCK)
/** Where a block visually ends: short entries keep a readable height and must not be covered. */
const visualEnd = (entry: CalendarEntry) =>
  Math.max(entry.endMinutes, entry.startMinutes + (minHeight(entry) / PX_PER_HOUR) * 60)

interface Placed {
  entry: CalendarEntry
  lane: number
  lanes: number
}

/** Entries that overlap share the column side by side. */
function placeInLanes(entries: CalendarEntry[]): Placed[] {
  const sorted = [...entries].sort((a, b) => a.startMinutes - b.startMinutes || a.key.localeCompare(b.key))
  const placed: Placed[] = []
  let cluster: Placed[] = []
  let laneEnds: number[] = []
  const flush = () => {
    for (const item of cluster) placed.push({ ...item, lanes: laneEnds.length })
    cluster = []
    laneEnds = []
  }
  for (const entry of sorted) {
    if (cluster.length && laneEnds.every((end) => end <= entry.startMinutes)) flush()
    const free = laneEnds.findIndex((end) => end <= entry.startMinutes)
    const lane = free === -1 ? laneEnds.length : free
    laneEnds[lane] = visualEnd(entry)
    cluster.push({ entry, lane, lanes: 1 })
  }
  flush()
  return placed
}

/**
 * Week calendar with a time axis (Figma 150:307, same layout language as the member week view).
 * Below `md` the same entries are listed per day, so nothing needs sideways scrolling on a phone.
 */
export function WeekCalendar({ weekStart, todayIso, entries, label }: {
  weekStart: string
  todayIso: string
  entries: CalendarEntry[]
  label: string
}) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const iso = addDaysIso(weekStart, index)
    const placed = placeInLanes(entries.filter((entry) => entry.dateIso === iso))
    return { iso, placed, lanes: Math.max(1, ...placed.map((item) => item.lanes)) }
  })
  // Closures of whole days must not stretch the axis to midnight.
  const timed = entries.filter((entry) => entry.endMinutes - entry.startMinutes < 12 * 60)
  const startHour = Math.min(HOURS_SHOWN.start, ...timed.map((entry) => Math.floor(entry.startMinutes / 60)))
  const endHour = Math.min(24, Math.max(HOURS_SHOWN.end, ...timed.map((entry) => Math.ceil(visualEnd(entry) / 60))))
  const markers = Array.from({ length: Math.floor((endHour - startHour) / 2) + 1 }, (_, index) => startHour + index * 2)
  const top = (minutes: number) => ((minutes - startHour * 60) / 60) * PX_PER_HOUR + GRID_PADDING
  const height = (endHour - startHour) * PX_PER_HOUR + GRID_PADDING * 3
  const columns = `56px ${days.map((day) => `minmax(${day.lanes * LANE_WIDTH}px, ${day.lanes}fr)`).join(' ')}`
  const dayTitle = (iso: string) => `${formatWeekdayVn(iso)} · ${formatDateVn(iso).slice(0, 5)}`

  return (
    <>
      <div role="group" aria-label={label} tabIndex={0}
        className="hidden overflow-x-auto rounded border border-border-default bg-bg-surface focus-visible:outline-2 focus-visible:outline-brand-orange md:block">
        <div className="w-max min-w-full">
          <div className="grid border-b border-border-default bg-bg-elevated" style={{ gridTemplateColumns: columns }}>
            <div className="flex h-11 items-center justify-end pr-2.5 text-xs font-medium text-text-muted">Giờ</div>
            {days.map((day) => (
              <div key={day.iso} aria-current={day.iso === todayIso ? 'date' : undefined}
                className={`flex h-11 items-center justify-center border-l border-border-default text-xs font-semibold ${
                  day.iso === todayIso ? 'border-t-2 border-t-brand-orange bg-brand-orange/10 text-brand-orange' : 'text-text-secondary'}`}>
                {dayTitle(day.iso)}
              </div>
            ))}
          </div>
          <div className="grid" style={{ gridTemplateColumns: columns, height }}>
            <div className="relative" aria-hidden="true">
              {markers.map((hour) => (
                <span key={hour} style={{ top: top(hour * 60) }}
                  className="absolute right-2.5 -translate-y-1/2 text-xs text-text-muted">
                  {String(hour).padStart(2, '0')}:00
                </span>
              ))}
            </div>
            {days.map((day) => (
              <section key={day.iso} aria-label={`${formatWeekdayVn(day.iso)} ${formatDateVn(day.iso)}`}
                className={`relative border-l border-border-default ${day.iso === todayIso ? 'bg-brand-orange/5' : ''}`}>
                {markers.map((hour) => (
                  <div key={hour} aria-hidden="true" style={{ top: top(hour * 60) }}
                    className="pointer-events-none absolute inset-x-0 h-px bg-white/5" />
                ))}
                {day.placed.map(({ entry, lane, lanes }) => {
                  const from = Math.max(entry.startMinutes, startHour * 60)
                  const to = Math.min(entry.endMinutes, endHour * 60)
                  return (
                    <CalendarBlock key={entry.key} entry={entry} className="absolute" style={{
                      top: top(from),
                      height: Math.max(minHeight(entry), ((to - from) / 60) * PX_PER_HOUR),
                      left: `calc(${(lane / lanes) * 100}% + 3px)`,
                      width: `calc(${100 / lanes}% - 6px)`,
                    }} />
                  )
                })}
              </section>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {days.filter((day) => day.placed.length).map((day) => (
          <section key={day.iso} aria-label={`${formatWeekdayVn(day.iso)} ${formatDateVn(day.iso)}`}
            className={`flex flex-col gap-2 rounded border bg-bg-surface p-2 ${day.iso === todayIso ? 'border-brand-orange' : 'border-border-default'}`}>
            <h2 className={`px-1 text-xs font-semibold ${day.iso === todayIso ? 'text-brand-orange' : 'text-text-secondary'}`}>
              {dayTitle(day.iso)}
            </h2>
            {day.placed.map(({ entry }) => <CalendarBlock key={entry.key} entry={entry} className="relative" />)}
          </section>
        ))}
      </div>
    </>
  )
}

function CalendarBlock({ entry, className, style }: {
  entry: CalendarEntry
  className: string
  style?: React.CSSProperties
}) {
  const { theme } = entry
  const body = (
    <>
      <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-1 rounded-sm ${theme.bar}`} />
      <span className={`truncate font-semibold text-text-primary ${entry.cancelled ? 'line-through' : ''}`}>{entry.title}</span>
      <span className={`truncate font-medium ${theme.metaText}`}>{entry.meta}</span>
      {entry.note && <span className="truncate text-text-secondary">{entry.note}</span>}
    </>
  )
  const base = `${className} flex min-w-0 flex-col overflow-hidden rounded-md border py-1 pl-3.5 pr-1.5 text-left text-xs leading-[1.35] ${theme.bg}`
  if (!entry.onSelect) {
    return (
      <div role="note" aria-label={entry.label} title={entry.label} style={style} className={`${base} border-border-default`}>
        {body}
      </div>
    )
  }
  return (
    <button type="button" onClick={entry.onSelect} aria-label={entry.label} title={entry.label}
      aria-pressed={entry.selected} style={style}
      className={`${base} cursor-pointer transition-colors hover:border-brand-orange focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-brand-orange ${
        entry.selected ? 'border-brand-orange ring-1 ring-brand-orange' : 'border-border-default'} ${entry.cancelled ? 'border-dashed' : ''}`}>
      {body}
    </button>
  )
}
