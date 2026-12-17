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
                className={`min-h-[112px] min-w-0 border-l border-t border-border-default p-2 [&:nth-child(7n+1)]:border-l-0 ${
                  day.iso === todayIso ? 'bg-brand-orange/5' : day.inMonth ? '' : 'bg-black/25'}`}>
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <span className={`inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1 text-xs font-semibold ${
                    day.iso === todayIso ? 'bg-brand-orange text-text-inverse'
                      : day.inMonth ? 'text-text-primary' : 'text-text-muted'}`}>
                    {Number(day.iso.slice(8))}
                  </span>
                  {day.entries.length > 0 && <span className="text-xs text-text-muted">{day.entries.length} buổi</span>}
                </div>
                <div className="flex flex-col gap-1">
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
  const tone = entry.cancelled ? 'bg-status-danger/10' : entry.theme.bg
  const border = entry.selected ? 'border-brand-orange ring-1 ring-brand-orange'
    : entry.cancelled ? 'border-dashed border-status-danger/40' : 'border-border-default'
  const baseClass = `flex min-w-0 flex-col rounded-[3px] border px-1.5 py-1 text-left text-xs leading-[1.5] ${tone} ${border}`
  const content = (
    <>
      <span className={`truncate ${entry.cancelled ? 'text-status-danger line-through' : 'text-text-primary'}`}>
        <span aria-hidden="true" className="mr-1 inline-block size-1.5 rounded-full align-middle"
          style={{ backgroundColor: entry.cancelled ? '#f05959' : entry.theme.dotColor }} />
        {clock(entry.startMinutes)} {entry.title}
      </span>
      {entry.note && <span className="truncate text-text-secondary">{entry.note}</span>}
    </>
  )

  if (entry.onSelect) {
    return (
      <button type="button" onClick={entry.onSelect} aria-label={entry.label} title={entry.label}
        aria-pressed={entry.selected}
        className={`${baseClass} cursor-pointer transition-colors hover:border-brand-orange focus-visible:outline-2 focus-visible:outline-brand-orange`}>
        {content}
      </button>
    )
  }

  return (
    <div role="note" aria-label={entry.label} title={entry.label} className={baseClass}>
      {content}
    </div>
  )
}
