/**
 * Calendar arithmetic of the date picker helper (pure, no Playwright, unit-tested by scripts/lib/e2e-helpers.test.mjs).
 * Dates are ISO calendar dates `YYYY-MM-DD`; no time zone is involved anywhere.
 */

export interface IsoDate {
  year: number
  month: number // 1-12
  day: number
}

export function parseIso(iso: string): IsoDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) throw new Error(`Expected an ISO calendar date (YYYY-MM-DD), got ${JSON.stringify(iso)}.`)
  const parsed = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  const probe = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day))
  if (probe.getUTCFullYear() !== parsed.year || probe.getUTCMonth() !== parsed.month - 1 || probe.getUTCDate() !== parsed.day) {
    throw new Error(`${iso} is not a real calendar date.`)
  }
  return parsed
}

/** `dd/mm/yyyy`, the text the trigger shows for an ISO date. */
export function displayDate(iso: string): string {
  const { year, month, day } = parseIso(iso)
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
}

/** Position (0-41) of a day in the 6x7 grid of its own month: Monday-first, leading days of the previous month first. */
export function gridIndex(iso: string): number {
  const { year, month, day } = parseIso(iso)
  const weekdayOfFirst = new Date(Date.UTC(year, month - 1, 1)).getUTCDay() // 0 = Sunday
  const leading = (weekdayOfFirst + 6) % 7
  return leading + day - 1
}

