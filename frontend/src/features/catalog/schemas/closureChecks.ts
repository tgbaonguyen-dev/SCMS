import type { OpeningHourEntry } from '@/features/reporting/types/manager.types'

/** Rules the server applies to every moved session, read once so the screen can refuse the same cases early. */
export interface ClosurePolicy {
  /** Sessions that start sooner than this many hours need the emergency flag and a reason. */
  minHours: number
  openingHours: OpeningHourEntry[]
}

export interface PlanChecks {
  policy: ClosurePolicy
  /** Problems found for sessions set to "push to the end", by session id. Empty text means the slot is fine. */
  pushIssues: Record<number, string>
}

export const DEFAULT_POLICY: ClosurePolicy = { minHours: 12, openingHours: [] }
export const NO_CHECKS: PlanChecks = { policy: DEFAULT_POLICY, pushIssues: {} }

const DAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] as const

/** ISO weekday of a YYYY-MM-DD date: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return day === 0 ? 7 : day
}

export function parseOpeningHours(raw?: string): OpeningHourEntry[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as OpeningHourEntry[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Empty when the slot fits the center's opening hours (or no hours are configured); otherwise the reason. */
export function openingHoursError(hours: readonly OpeningHourEntry[], date: string, start: string, end: string): string {
  const rule = hours.find(item => item.day === isoWeekday(date))
  if (!rule) return ''
  const label = DAY_LABELS[rule.day - 1] ?? `ngày ${rule.day}`
  if (rule.closed) return `Trung tâm đóng cửa vào ${label}, không thể xếp lịch.`
  if (start < rule.open || end > rule.close) {
    return `Khung giờ ${start}–${end} nằm ngoài giờ mở cửa ${label} (${rule.open}–${rule.close}).`
  }
  return ''
}
