import type { PublicOpeningHourItem } from '@/features/catalog/api/publicApi'

export interface OpeningHoursGroup {
  /** `T2–T6`, `T7` or `CN`. */
  days: string
  /** `06:00 – 21:00` or `Nghỉ`. */
  hours: string
}

const DAY_SHORT: Record<number, string> = { 1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7', 7: 'CN' }

function rangeOf(item: PublicOpeningHourItem): string {
  return item.isClosed ? 'Nghỉ' : `${item.openTime} – ${item.closeTime}`
}

/**
 * Merges neighbouring weekdays that share the same hours (Mon–Sun order). Days the configuration does not mention are
 * left out instead of being shown as open or closed.
 */
export function groupOpeningHours(items: PublicOpeningHourItem[]): OpeningHoursGroup[] {
  const byDay = new Map(items.map((item) => [item.dayOfWeek, item]))
  const groups: Array<{ first: number; last: number; hours: string }> = []
  for (let day = 1; day <= 7; day += 1) {
    const item = byDay.get(day)
    if (!item) continue
    const hours = rangeOf(item)
    const tail = groups[groups.length - 1]
    if (tail && tail.last === day - 1 && tail.hours === hours) tail.last = day
    else groups.push({ first: day, last: day, hours })
  }
  return groups.map((group) => ({
    days: group.first === group.last
      ? DAY_SHORT[group.first]
      : `${DAY_SHORT[group.first]}–${DAY_SHORT[group.last]}`,
    hours: group.hours,
  }))
}
