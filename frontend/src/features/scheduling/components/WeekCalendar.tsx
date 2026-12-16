import { useMemo } from 'react'
import type { CalendarTheme } from '@/features/scheduling/utils/sportTheme'
import { cn } from '@/utils/cn'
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

interface ShiftDefinition {
  id: 'morning' | 'afternoon' | 'evening'
  name: string
  range: string
  matches: (startMinutes: number) => boolean
}

const SHIFTS: readonly ShiftDefinition[] = [
  {
    id: 'morning',
    name: 'Sáng',
    range: '05:30–12:00',
    matches: (m) => m < 12 * 60,
  },
  {
    id: 'afternoon',
    name: 'Chiều',
    range: '12:00–17:30',
    matches: (m) => m >= 12 * 60 && m < 17 * 60 + 30,
  },
  {
    id: 'evening',
    name: 'Tối',
    range: '17:30–22:00',
    matches: (m) => m >= 17 * 60 + 30,
  },
]

function formatMinutesRange(startMinutes: number, endMinutes: number): string {
  const fmt = (m: number) => {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(m)))
    const hh = String(Math.floor(clamped / 60)).padStart(2, '0')
    const mm = String(clamped % 60).padStart(2, '0')
    return `${hh}:${mm}`
  }
  return `${fmt(startMinutes)} – ${fmt(endMinutes)}`
}

/** Strips a leading `HH:MM · ` prefix from `meta` so we don't repeat the time range twice. */
function cleanRoomMeta(meta: string): string {
  return meta.replace(/^\d{2}:\d{2}(?:\s*[–-]\s*\d{2}:\d{2})?\s*·\s*/, '').trim()
}

function SessionCard({ entry, compact = false }: { entry: CalendarEntry; compact?: boolean }) {
  const timeRange = formatMinutesRange(entry.startMinutes, entry.endMinutes)
  const roomMeta = cleanRoomMeta(entry.meta)

  const inner = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'absolute bottom-2 left-1.5 top-2 w-[3px] rounded-full transition-opacity',
          entry.theme.bar,
          entry.cancelled && 'opacity-50',
        )}
      />
      <div className="flex items-center justify-between gap-1.5 pl-2.5">
        <span
          className={cn(
            'font-sans text-[11px] font-medium tabular-nums leading-none',
            entry.selected ? 'text-brand-orange' : 'text-text-secondary',
          )}
        >
          {timeRange}
        </span>
        {entry.cancelled && (
          <span className="rounded bg-status-error/15 px-1.5 py-0.5 font-sans text-[9px] font-semibold uppercase text-status-error">
            Hủy
          </span>
        )}
      </div>
      <span
        className={cn(
          'mt-1 block pl-2.5 font-sans font-semibold leading-snug text-text-primary',
          compact ? 'line-clamp-2 text-[12px]' : 'text-[13px]',
          entry.cancelled && 'line-through text-text-secondary',
        )}
      >
        {entry.title}
      </span>
      {roomMeta && (
        <span className="mt-0.5 block truncate pl-2.5 font-sans text-[11px] text-text-muted">
          {roomMeta}
        </span>
      )}
      {entry.note && (
        <span className="mt-0.5 block truncate pl-2.5 font-sans text-[10.5px] text-text-muted/80">
          {entry.note}
        </span>
      )}
    </>
  )

  const cardClass = cn(
    'group relative flex w-full flex-col rounded-md border border-white/[0.08] bg-[#151720] px-2.5 py-2 text-left transition-colors duration-150',
    entry.cancelled && 'opacity-55',
    entry.selected && 'border-brand-orange bg-[#1c1a18]',
  )

  if (entry.onSelect) {
    return (
      <button
        type="button"
        data-testid={entry.key}
        aria-label={entry.label}
        aria-pressed={entry.selected}
        onClick={entry.onSelect}
        className={cn(
          cardClass,
          'cursor-pointer hover:border-white/[0.2] hover:bg-[#1b1e2a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange',
        )}
      >
        {inner}
      </button>
    )
  }

  return (
    <div role="note" aria-label={entry.label} className={cardClass}>
      {inner}
    </div>
  )
}

/**
 * Architectural 3-Shift Week Schedule Board (Ca Sáng / Ca Chiều / Ca Tối).
 * Preserves flexible per-sport session durations while fitting the entire week cleanly on one screen.
 */
export function WeekCalendar({
  weekStart,
  todayIso,
  entries,
  label,
}: {
  weekStart: string
  todayIso: string
  entries: CalendarEntry[]
  label: string
}) {
  const days = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const iso = addDaysIso(weekStart, index)
        const ddmm = formatDateVn(iso).slice(0, 5)
        const [dayNum, monthNum] = ddmm.split('/')
        const dayEntries = entries
          .filter((entry) => entry.dateIso === iso)
          .sort((a, b) => a.startMinutes - b.startMinutes || a.key.localeCompare(b.key))
        return {
          iso,
          weekday: formatWeekdayVn(iso),
          dayNum,
          monthNum,
          isToday: iso === todayIso,
          entries: dayEntries,
        }
      }),
    [weekStart, todayIso, entries],
  )

  const shiftRows = useMemo(
    () =>
      SHIFTS.map((shift) => ({
        shift,
        byDay: days.map((day) => day.entries.filter((e) => shift.matches(e.startMinutes))),
      })),
    [days],
  )

  return (
    <>
      {/* Desktop 3-Shift Week Board */}
      <div
        role="group"
        aria-label={label}
        tabIndex={0}
        className="hidden overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/92 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 md:block"
      >
        {/* Day Column Headers */}
        <div className="grid grid-cols-[88px_repeat(7,minmax(0,1fr))] border-b border-white/[0.08] bg-[#12131a]/90">
          <div aria-hidden="true" className="border-r border-white/[0.06]" />

          {days.map((day) => (
            <div
              key={day.iso}
              className={cn(
                'flex flex-col items-center justify-center gap-1 border-r border-white/[0.06] px-2 py-3 last:border-r-0',
                day.isToday && 'bg-brand-orange/[0.06]',
              )}
            >
              <span
                className={cn(
                  'font-sans text-[10px] font-semibold uppercase tracking-[0.08em]',
                  day.isToday ? 'text-brand-orange' : 'text-text-muted',
                )}
              >
                {day.weekday}
              </span>
              <span className="inline-flex items-baseline gap-0.5 tabular-nums">
                <span
                  className={cn(
                    'inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 font-display text-[14px] font-bold',
                    day.isToday
                      ? 'bg-brand-orange text-[#09090b]'
                      : 'text-text-primary',
                  )}
                >
                  {day.dayNum}
                </span>
                <span className="font-sans text-[11px] text-text-muted/75">/{day.monthNum}</span>
              </span>
            </div>
          ))}
        </div>

        {/* 3 Shift Rows */}
        <div className="divide-y divide-white/[0.06]">
          {shiftRows.map(({ shift, byDay }) => (
            <div
              key={shift.id}
              className="grid min-h-[112px] grid-cols-[88px_repeat(7,minmax(0,1fr))]"
            >
              {/* Clean typographic shift label */}
              <div className="flex flex-col justify-start border-r border-white/[0.06] bg-[#111218]/60 px-3 py-3">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  {shift.name}
                </span>
                <span className="mt-0.5 font-sans text-[10px] tabular-nums text-text-muted/65">
                  {shift.range}
                </span>
              </div>

              {/* 7 Day Cells */}
              {days.map((day, dayIndex) => {
                const cellEntries = byDay[dayIndex]
                return (
                  <div
                    key={`${shift.id}-${day.iso}`}
                    data-testid={`shift-${shift.id}-${day.iso}`}
                    className={cn(
                      'flex flex-col gap-2 border-r border-white/[0.05] p-2 last:border-r-0',
                      day.isToday && 'bg-brand-orange/[0.025]',
                    )}
                  >
                    {cellEntries.map((entry) => (
                      <SessionCard key={entry.key} entry={entry} compact />
                    ))}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Mobile stacked view */}
      <div className="flex flex-col gap-3 md:hidden" role="group" aria-label={label}>
        {days.map((day) => (
          <section
            key={day.iso}
            className={cn(
              'rounded-xl border bg-[#0e0e12]/92 p-3.5 backdrop-blur-md',
              day.isToday ? 'border-brand-orange/45' : 'border-white/[0.08]',
            )}
          >
            <header className="mb-2.5 flex items-center justify-between border-b border-white/[0.07] pb-2">
              <h3
                className={cn(
                  'font-display text-[14px] font-bold',
                  day.isToday ? 'text-brand-orange' : 'text-text-primary',
                )}
              >
                {day.weekday} · {day.dayNum}/{day.monthNum}
              </h3>
              {day.isToday && (
                <span className="rounded bg-brand-orange/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-brand-orange">
                  Hôm nay
                </span>
              )}
            </header>
            {day.entries.length === 0 ? (
              <p className="font-sans text-[12px] text-text-muted">Không có lịch.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {day.entries.map((entry) => (
                  <li key={entry.key}>
                    <SessionCard entry={entry} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
