import { useMemo } from 'react'
import { Moon, Sun, Sunrise, type LucideIcon } from 'lucide-react'
import { type StatusDotTone } from '@/components/domain/StatusDot'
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
  /** Session state, shown as a coloured dot + label. */
  status?: { label: string; tone: StatusDotTone }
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
  icon: LucideIcon
  matches: (startMinutes: number) => boolean
}

const SHIFTS: readonly ShiftDefinition[] = [
  {
    id: 'morning',
    name: 'Sáng',
    icon: Sunrise,
    range: 'Trước 12:00',
    matches: (m) => m < 12 * 60,
  },
  {
    id: 'afternoon',
    name: 'Chiều',
    icon: Sun,
    range: '12:00–17:30',
    matches: (m) => m >= 12 * 60 && m < 17 * 60 + 30,
  },
  {
    id: 'evening',
    name: 'Tối',
    icon: Moon,
    range: 'Từ 17:30',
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

const STATUS_DOT: Record<StatusDotTone, string> = {
  success: 'bg-status-success',
  orange: 'bg-brand-orange',
  warning: 'bg-status-warning',
  danger: 'bg-status-danger',
  info: 'bg-status-info',
  muted: 'bg-text-muted',
}

function SessionCard({ entry, compact = false }: { entry: CalendarEntry; compact?: boolean }) {
  const timeRange = formatMinutesRange(entry.startMinutes, entry.endMinutes)
  const roomMeta = cleanRoomMeta(entry.meta)

  // A card that opens a detail dialog shows only when and what; the rest is read in the dialog.
  // A read-only block (a room closure) has no dialog, so it keeps its room and reason.
  const showDetail = !entry.onSelect
  const inner = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'absolute bottom-0 left-0 top-0 w-1 rounded-l-lg transition-opacity',
          entry.theme.bar,
          entry.cancelled && 'opacity-50',
        )}
      />
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            'font-sans text-xs font-semibold tabular-nums leading-normal',
            entry.selected ? 'text-brand-orange' : entry.theme.metaText,
          )}
        >
          {timeRange}
        </span>
        {entry.status && !showDetail && (
          <span aria-hidden="true" title={entry.status.label} data-status-dot={entry.status.tone}
            className={cn('size-2 shrink-0 rounded-full', STATUS_DOT[entry.status.tone])} />
        )}
      </span>
      <span
        className={cn(
          'mt-1 block font-sans font-semibold leading-snug text-text-primary',
          compact ? 'line-clamp-2 text-[13px]' : 'text-[14px]',
          entry.cancelled && 'line-through text-text-secondary',
        )}
      >
        {entry.title}
      </span>
      {showDetail && roomMeta && (
        <span title={roomMeta} className="mt-1 line-clamp-2 break-words font-sans text-xs text-text-secondary">
          {roomMeta}
        </span>
      )}
      {showDetail && entry.note && (
        <span title={entry.note} className="line-clamp-2 break-words font-sans text-xs text-text-muted">
          {entry.note}
        </span>
      )}
    </>
  )

  const cardClass = cn(
    'group relative flex w-full flex-col overflow-hidden rounded-lg border py-2 pl-3.5 pr-2.5 text-left shadow-sm transition-[border-color,background-color,box-shadow] duration-150',
    entry.cancelled ? 'border-dashed border-status-danger/40 bg-status-danger/[0.06] opacity-70' : 'border-white/[0.08]',
    !entry.cancelled && entry.theme.bg,
    entry.selected && 'border-brand-orange ring-1 ring-brand-orange',
  )

  if (entry.onSelect) {
    return (
      <button
        type="button"
        data-testid={entry.key}
        aria-label={entry.label}
        title={entry.label}
        aria-pressed={entry.selected}
        onClick={entry.onSelect}
        className={cn(
          cardClass,
          'cursor-pointer hover:border-white/[0.28] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange',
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
        className="hidden overflow-hidden rounded-xl border border-border-default bg-bg-card shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40 lg:block"
      >
        {/* Day Column Headers */}
        <div className="grid grid-cols-[96px_repeat(7,minmax(0,1fr))] border-b border-white/[0.08] bg-bg-table-head">
          <div aria-hidden="true" className="border-r border-white/[0.06]" />

          {days.map((day) => (
            <div
              key={day.iso}
              className={cn(
                'flex flex-col items-center justify-center gap-1 border-r border-white/[0.06] px-2 py-3 last:border-r-0',
                day.isToday && 'bg-brand-orange/[0.08] shadow-[inset_0_2px_0_0_var(--color-brand-orange)]',
              )}
            >
              <span
                className={cn(
                  'font-sans text-xs font-semibold uppercase tracking-[0.08em]',
                  day.isToday ? 'text-brand-orange' : 'text-text-muted',
                )}
              >
                {day.weekday}
              </span>
              <span className="inline-flex items-baseline gap-0.5 tabular-nums">
                <span
                  className={cn(
                    'inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 font-sans text-[14px] font-bold',
                    day.isToday
                      ? 'bg-brand-orange text-[#09090b]'
                      : 'text-text-primary',
                  )}
                >
                  {day.dayNum}
                </span>
                <span className="font-sans text-xs text-text-muted/75">/{day.monthNum}</span>
              </span>
            </div>
          ))}
        </div>

        {/* 3 Shift Rows */}
        <div className="divide-y divide-white/[0.06]">
          {shiftRows.map(({ shift, byDay }) => (
            <div
              key={shift.id}
              className="grid min-h-[120px] grid-cols-[96px_repeat(7,minmax(0,1fr))]"
            >
              {/* Shift label */}
              <div className="flex flex-col justify-start gap-0.5 border-r border-white/[0.06] bg-[#111218]/60 px-3 py-3">
                <span className="inline-flex items-center gap-1.5 font-sans text-[13px] font-semibold text-text-primary">
                  <shift.icon className="size-3.5 text-text-muted" aria-hidden="true" />
                  {shift.name}
                </span>
                <span className="font-sans text-xs tabular-nums text-text-muted">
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
                      'flex flex-col gap-2 border-r border-white/[0.05] p-2 transition-colors last:border-r-0',
                      day.isToday && 'bg-brand-orange/[0.04]',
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
      <div className="flex flex-col gap-3 lg:hidden" role="group" aria-label={label}>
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
                  'font-sans text-[14px] font-bold',
                  day.isToday ? 'text-brand-orange' : 'text-text-primary',
                )}
              >
                {day.weekday} · {day.dayNum}/{day.monthNum}
              </h3>
              {day.isToday && (
                <span className="rounded bg-brand-orange/15 px-2 py-0.5 font-sans text-xs font-semibold text-brand-orange">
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
