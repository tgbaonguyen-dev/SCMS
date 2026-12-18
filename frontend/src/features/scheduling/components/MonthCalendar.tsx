import { StatusDot } from '@/components/domain/StatusDot'
import type { CalendarEntry } from '@/features/scheduling/components/WeekCalendar'
import { clock } from '@/features/scheduling/utils/calendarEntries'
import { WEEKDAYS } from '@/features/scheduling/utils/classSchedule'
import { formatDateVn, formatWeekdayVn, monthGridDays } from '@/utils/date'

/**
 * Month grid of the same entries as WeekCalendar, shared by the member and Coach schedules.
 * With `listOnMobile` the days of the month that have entries are listed below `md`;
 * otherwise the grid scrolls sideways.
 */
export function MonthCalendar({ monthIso, todayIso, entries, label, listOnMobile = false }: {
  /** Any day of the month shown, `YYYY-MM-DD`. */
  monthIso: string
  todayIso: string
  entries: CalendarEntry[]
  label: string
  listOnMobile?: boolean
}) {
  const month = monthIso.slice(0, 7)
  const days = monthGridDays(monthIso).map((iso) => ({
    iso,
    inMonth: iso.startsWith(month),
    entries: entries.filter((entry) => entry.dateIso === iso).sort((a, b) => a.startMinutes - b.startMinutes),
  }))

  return (
    <>
      <div role="group" aria-label={label} tabIndex={0}
        className={`overflow-x-auto rounded border border-border-default bg-bg-surface focus-visible:outline-2 focus-visible:outline-brand-orange ${
          listOnMobile ? 'hidden md:block' : ''}`}>
        <div className="min-w-[700px]">
          <div className="grid grid-cols-7 border-b border-border-default bg-bg-elevated" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <div key={day.value}
                className="flex h-11 items-center justify-center border-l border-border-default text-xs font-semibold text-text-secondary first:border-l-0">
                {day.label}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => (
              <section key={day.iso} aria-label={`${formatWeekdayVn(day.iso)} ${formatDateVn(day.iso)}`}
                aria-current={day.iso === todayIso ? 'date' : undefined}
                className={`min-h-[120px] min-w-0 border-l border-t border-border-default p-2 [&:nth-child(7n+1)]:border-l-0 ${
                  day.iso === todayIso ? 'bg-brand-orange/5' : day.inMonth ? '' : 'bg-black/25'}`}>
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-semibold ${
                    day.iso === todayIso ? 'bg-brand-orange text-text-inverse'
                      : day.inMonth ? 'text-text-primary' : 'text-text-muted'}`}>
                    {Number(day.iso.slice(8))}
                  </span>
                  {day.entries.length > 0 && (
                    <span className="rounded-full bg-white/[0.06] px-1.5 text-xs tabular-nums text-text-secondary">{day.entries.length} buổi</span>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  {day.entries.map((entry) => <MonthChip key={entry.key} entry={entry} />)}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>

      {listOnMobile && (
        <div className="flex flex-col gap-3 md:hidden">
          {days.filter((day) => day.inMonth && day.entries.length).map((day) => (
            <section key={day.iso} aria-label={`${formatWeekdayVn(day.iso)} ${formatDateVn(day.iso)}`}
              className={`flex flex-col gap-2 rounded border bg-bg-surface p-2 ${
                day.iso === todayIso ? 'border-brand-orange' : 'border-border-default'}`}>
              <h2 className={`px-1 text-xs font-semibold ${day.iso === todayIso ? 'text-brand-orange' : 'text-text-secondary'}`}>
                {formatWeekdayVn(day.iso)} · {formatDateVn(day.iso).slice(0, 5)}
              </h2>
              {day.entries.map((entry) => <MonthChip key={entry.key} entry={entry} />)}
            </section>
          ))}
        </div>
      )}
    </>
  )
}

function MonthChip({ entry }: { entry: CalendarEntry }) {
  const tone = entry.cancelled ? 'bg-status-danger/10' : 'bg-bg-surface'
  const border = entry.selected ? 'border-brand-orange ring-1 ring-brand-orange'
    : entry.cancelled ? 'border-dashed border-status-danger/40' : 'border-white/[0.08]'
  const baseClass = `flex min-w-0 flex-col rounded-md border border-l-[3px] px-2 py-1 text-left text-xs leading-[1.45] ${tone} ${border}`
  const barColor = { borderLeftColor: entry.cancelled ? '#f05959' : entry.theme.dotColor }
  const content = (
    <>
      <span className={`font-semibold tabular-nums ${entry.cancelled ? 'text-status-danger' : 'text-text-secondary'}`}>
        {clock(entry.startMinutes)}
      </span>
      <span className={`line-clamp-2 break-words ${entry.cancelled ? 'text-text-secondary line-through' : 'text-text-primary'}`}>
        {entry.title}
      </span>
      {entry.status && <StatusDot tone={entry.status.tone} label={entry.status.label} className="text-xs" />}
    </>
  )

  if (entry.onSelect) {
    return (
      <button type="button" onClick={entry.onSelect} aria-label={entry.label} title={entry.label}
        aria-pressed={entry.selected} style={barColor}
        className={`${baseClass} cursor-pointer transition-colors hover:border-white/[0.3] focus-visible:outline-2 focus-visible:outline-brand-orange`}>
        {content}
      </button>
    )
  }

  return (
    <div role="note" aria-label={entry.label} title={entry.label} style={barColor} className={baseClass}>
      {content}
    </div>
  )
}
