import type { StatusDotTone } from '@/components/domain/StatusDot'
import type { ScheduleConflict, ScheduleConflictType } from '@/features/scheduling/types/classManagement.types'
import { formatDateVn, formatTimeVn, formatWeekdayVn } from '@/utils/date'
import { CLOSURE_TYPE_META, type EnumMeta, getEnumMeta } from '@/utils/enumLabels'

/** ISO 8601 weekdays, as stored by the server. */
export const WEEKDAYS = [
  { value: 1, short: 'T2', label: 'Thứ 2' },
  { value: 2, short: 'T3', label: 'Thứ 3' },
  { value: 3, short: 'T4', label: 'Thứ 4' },
  { value: 4, short: 'T5', label: 'Thứ 5' },
  { value: 5, short: 'T6', label: 'Thứ 6' },
  { value: 6, short: 'T7', label: 'Thứ 7' },
  { value: 7, short: 'CN', label: 'Chủ nhật' },
] as const

export function formatWeekdays(days: readonly number[]): string {
  return WEEKDAYS.filter((day) => days.includes(day.value)).map((day) => day.short).join(' · ') || '—'
}

/** 'HH:mm:ss' (TimeOnly) → 'HH:mm'. */
export const shortTime = (time: string) => time.slice(0, 5)

export const formatTimeRange = (startsAt: string, endsAt: string) =>
  `${formatTimeVn(startsAt)} – ${formatTimeVn(endsAt)}`

export const formatSessionSlot = (startsAt: string, endsAt: string) =>
  `${formatWeekdayVn(startsAt)} · ${formatDateVn(startsAt)} · ${formatTimeRange(startsAt, endsAt)}`

const CONFLICT_LABELS: Record<ScheduleConflictType, string> = {
  ROOM_CLOSURE: 'Phòng bị khóa',
  ROOM_CONFLICT: 'Trùng phòng',
  COACH_CONFLICT: 'Trùng lịch Huấn luyện viên',
}

/** Server conflict messages embed the stored closure type, e.g. "(MAINTENANCE)". */
export const translateClosureTypes = (message: string) =>
  message.replaceAll('lịch chặn phòng', 'lịch khóa phòng').replace(/\((MAINTENANCE|EVENT|OTHER)\)/g, (_, code: string) => `(${getEnumMeta(CLOSURE_TYPE_META, code).label})`)

export function describeConflict(conflict: ScheduleConflict): { label: string; detail: string } {
  return {
    label: CONFLICT_LABELS[conflict.conflictType] ?? 'Xung đột lịch',
    detail: translateClosureTypes(conflict.detail),
  }
}

export function statusTone(meta: EnumMeta): StatusDotTone {
  return meta.tone === 'neutral' ? 'muted' : meta.tone
}
