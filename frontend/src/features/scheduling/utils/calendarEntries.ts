import type { CalendarEntry } from '@/features/scheduling/components/WeekCalendar'
import type { RoomClosureDto } from '@/features/catalog/types/closure.types'
import type { CalendarSession } from '@/features/scheduling/types/classManagement.types'
import { formatTimeRange, statusTone } from '@/features/scheduling/utils/classSchedule'
import { type CalendarTheme, getSportTheme } from '@/features/scheduling/utils/sportTheme'
import { addDaysIso, todayIsoVn } from '@/utils/date'
import { CLOSURE_TYPE_META, SESSION_STATUS_META, getEnumMeta } from '@/utils/enumLabels'

/** Figma 150:307 maintenance block. */
export const BLOCKED_THEME: CalendarTheme = {
  bg: 'bg-[rgba(33,22,24,0.96)]',
  bar: 'bg-[#f05959]',
  metaText: 'text-[#f59494]',
  dotColor: '#f05959',
}

const dayStart = (dateIso: string) => Date.parse(`${dateIso}T00:00:00+07:00`)
const minutesIn = (dateIso: string, instant: string) =>
  Math.min(1440, Math.max(0, (Date.parse(instant) - dayStart(dateIso)) / 60_000))

export function sessionEntry(
  session: CalendarSession,
  view: 'room' | 'coach',
  extra: Pick<CalendarEntry, 'selected' | 'onSelect'>,
): CalendarEntry {
  const dateIso = todayIsoVn(new Date(session.startsAt))
  const cancelled = session.status === 'CANCELLED'
  const meta = SESSION_STATUS_META[session.status]
  const status = meta && session.status !== 'DRAFT' ? { label: meta.label, tone: statusTone(meta) } : undefined
  // A substitute session keeps its marker after it is finished or cancelled (UC34).
  const note = [session.sessionType === 'MAKEUP' ? 'Học bù' : session.sessionType === 'EXTRA' ? 'Bổ sung' : undefined, session.isSubstitute ? 'Dạy thay' : undefined].filter(Boolean).join(' · ') || undefined
  return {
    key: `session-${session.id}`,
    dateIso,
    startMinutes: minutesIn(dateIso, session.startsAt),
    endMinutes: minutesIn(dateIso, session.endsAt),
    title: session.className,
    meta: view === 'room' ? session.roomName : session.coachName,
    note,
    status,
    theme: cancelled ? BLOCKED_THEME : getSportTheme(session.sportName),
    cancelled,
    label: [formatTimeRange(session.startsAt, session.endsAt), session.className, session.roomName, session.coachName, note, status?.label]
      .filter(Boolean).join(' · '),
    ...extra,
  }
}

/** One read-only block for every day of the week that an active closure touches. */
export function closureEntries(closures: RoomClosureDto[], weekStart: string): CalendarEntry[] {
  return Array.from({ length: 7 }, (_, index) => addDaysIso(weekStart, index)).flatMap((dateIso) =>
    closures
      .filter((closure) => closure.status === 'ACTIVE'
        && Date.parse(closure.startsAt) < dayStart(addDaysIso(dateIso, 1))
        && Date.parse(closure.endsAt) > dayStart(dateIso))
      .map((closure) => {
        const startMinutes = minutesIn(dateIso, closure.startsAt)
        const endMinutes = minutesIn(dateIso, closure.endsAt)
        const type = getEnumMeta(CLOSURE_TYPE_META, closure.closureType).label
        const hours = startMinutes === 0 && endMinutes === 1440 ? 'Cả ngày'
          : `${clock(startMinutes)}–${clock(endMinutes)}`
        return {
          key: `closure-${closure.id}-${dateIso}`,
          dateIso,
          startMinutes,
          endMinutes,
          title: type,
          meta: closure.roomName,
          note: closure.reason || (startMinutes === 0 && endMinutes === 1440 ? hours : undefined),
          theme: BLOCKED_THEME,
          label: `Khóa phòng ${closure.roomName} · ${type} · ${hours}${closure.reason ? ` · ${closure.reason}` : ''}`,
        }
      }))
}

export const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(Math.round(minutes % 60)).padStart(2, '0')}`

/** Legend of the sports actually on screen; sports sharing a colour share one entry. */
export function sportLegend(sessions: CalendarSession[]): { color: string; label: string }[] {
  const byColor = new Map<string, Set<string>>()
  for (const session of sessions) {
    const color = getSportTheme(session.sportName).dotColor
    byColor.set(color, (byColor.get(color) ?? new Set()).add(session.sportName))
  }
  return [...byColor].map(([color, names]) => ({ color, label: [...names].sort((a, b) => a.localeCompare(b, 'vi')).join(', ') }))
}
