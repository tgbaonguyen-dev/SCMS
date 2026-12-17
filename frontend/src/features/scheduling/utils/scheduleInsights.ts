import type {
  ScheduleConflict,
  SchedulePreview,
} from '@/features/scheduling/types/classManagement.types'

type PreviewSessionItem = SchedulePreview['sessions'][number]
interface BusySessionLike {
  className: string
  startsAt: string
  endsAt: string
}
import { describeConflict, WEEKDAYS } from './classSchedule'
import { formatDateVn, formatTimeVn } from '@/utils/date'

export interface GroupedBusySlot {
  key: string
  className: string
  weekdaysText: string
  timeRange: string
}

export interface ConflictGroupSummary {
  key: string
  label: string
  target: string
  count: number
  weekdaysText: string
  dateSpan: string
}

export const WEEKDAY_PRESETS: ReadonlyArray<{ label: string; days: readonly number[] }> = [
  { label: '2-4-6', days: [1, 3, 5] },
  { label: '3-5-7', days: [2, 4, 6] },
  { label: 'T7-CN', days: [6, 7] },
]

export const DURATION_PRESETS = [60, 90, 120] as const

export function isoWeekdayFromInstant(isoInstant: string): number {
  const vnDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(isoInstant))
  return isoWeekdayFromDate(vnDate)
}

export function isoWeekdayFromDate(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day === 0 ? 7 : day
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes))
  const h = String(Math.floor(clamped / 60)).padStart(2, '0')
  const m = String(clamped % 60).padStart(2, '0')
  return `${h}:${m}`
}

/**
 * Strips repeated prefix from server conflict messages so we never print
 * "Trùng phòng: Trùng phòng với lớp 'X'."
 */
export function cleanConflictTarget(detail: string): string {
  const trimmed = detail.trim().replace(/\.$/, '')
  const classMatch = /(?:Trùng phòng|Trùng lịch HLV|Trùng lịch Huấn luyện viên)\s+với\s+lớp\s+['"‘’“”]?(.+?)['"‘’“”]?$/i.exec(trimmed)
  if (classMatch?.[1]) return classMatch[1].trim()
  return trimmed
}

export function compactConflictLine(conflict: ScheduleConflict): { label: string; target: string } {
  const { label, detail } = describeConflict(conflict)
  const shortLabel = label === 'Trùng lịch Huấn luyện viên' ? 'Trùng HLV' : label
  return { label: shortLabel, target: cleanConflictTarget(detail) }
}

/**
 * Merges multiple conflicts on the same target class within one session into a single line:
 * e.g. ROOM_CONFLICT + COACH_CONFLICT on "Yoga Căn Bản K01" -> "Trùng phòng & HLV — Yoga Căn Bản K01".
 */
export function mergeSessionConflicts(conflicts: readonly ScheduleConflict[]): Array<{ label: string; target: string }> {
  const byTarget = new Map<string, Set<string>>()
  for (const conflict of conflicts) {
    const { label, target } = compactConflictLine(conflict)
    let labels = byTarget.get(target)
    if (!labels) {
      labels = new Set()
      byTarget.set(target, labels)
    }
    labels.add(label)
  }
  return Array.from(byTarget.entries()).map(([target, labels]) => ({
    label: formatConflictLabels(labels),
    target,
  }))
}

function formatConflictLabels(labels: Set<string>): string {
  const hasRoom = labels.has('Trùng phòng')
  const hasCoach = labels.has('Trùng HLV')
  if (hasRoom && hasCoach && labels.size === 2) return 'Trùng phòng & HLV'
  return [...labels].join(', ')
}

/**
 * Groups individual busy sessions of a room into recurring class patterns:
 * e.g. "Bóng Chuyền Sáng K01" -> "T3, T5, T7 · 07:00–10:00".
 */
export function groupBusySlotsByPattern(slots: readonly BusySessionLike[]): GroupedBusySlot[] {
  const map = new Map<string, { className: string; timeRange: string; days: Set<number> }>()
  for (const slot of slots) {
    const timeRange = `${formatTimeVn(slot.startsAt)}–${formatTimeVn(slot.endsAt)}`
    const key = `${slot.className}||${timeRange}`
    let entry = map.get(key)
    if (!entry) {
      entry = { className: slot.className, timeRange, days: new Set<number>() }
      map.set(key, entry)
    }
    entry.days.add(isoWeekdayFromInstant(slot.startsAt))
  }
  return Array.from(map.entries()).map(([key, value]) => ({
    key,
    className: value.className,
    weekdaysText: WEEKDAYS.filter((d) => value.days.has(d.value)).map((d) => d.short).join(', '),
    timeRange: value.timeRange,
  }))
}

/**
 * Groups session conflicts by target class (merging room + coach overlap on the same class)
 * so 6 sessions conflicting with "Yoga Căn Bản K01" appear as ONE clean line.
 */
export function summarizePreviewConflicts(
  sessions: readonly PreviewSessionItem[],
  conflicts: readonly ScheduleConflict[],
): ConflictGroupSummary[] {
  const sessionBySeq = new Map(sessions.map((s) => [s.seqNo, s]))
  const map = new Map<
    string,
    { labels: Set<string>; target: string; seqs: Set<number>; days: Set<number>; dates: string[] }
  >()

  for (const conflict of conflicts) {
    const { label, target } = compactConflictLine(conflict)
    let entry = map.get(target)
    if (!entry) {
      entry = { labels: new Set(), target, seqs: new Set(), days: new Set(), dates: [] }
      map.set(target, entry)
    }
    entry.labels.add(label)
    entry.seqs.add(conflict.seqNo)
    const session = sessionBySeq.get(conflict.seqNo)
    if (session) {
      entry.days.add(isoWeekdayFromDate(session.date))
      entry.dates.push(session.date)
    }
  }

  return Array.from(map.entries())
    .map(([key, value]) => {
      const sortedDates = [...new Set(value.dates)].sort()
      const first = sortedDates[0]
      const last = sortedDates[sortedDates.length - 1]
      const dateSpan =
        !first ? '' : first === last ? formatDateVn(first).slice(0, 5) : `${formatDateVn(first).slice(0, 5)}–${formatDateVn(last).slice(0, 5)}`
      return {
        key,
        label: formatConflictLabels(value.labels),
        target: value.target,
        count: value.seqs.size,
        weekdaysText: WEEKDAYS.filter((d) => value.days.has(d.value)).map((d) => d.short).join(', '),
        dateSpan,
      }
    })
    .sort((a, b) => b.count - a.count)
}
