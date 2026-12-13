/**
 * Vietnam business dates for specs. The application computes every business date in Asia/Ho_Chi_Minh
 * (`@/utils/date`), never in the browser's or the runner's time zone, so specs that need "today", "yesterday" or
 * "N days from now" must do the same. All values are ISO calendar dates (`YYYY-MM-DD`).
 */

const VN_PARTS = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })

/** The Vietnam calendar date of an instant. */
export function vnDateOf(instant: Date): string {
  const parts = Object.fromEntries(VN_PARTS.formatToParts(instant).map((part) => [part.type, part.value]))
  return `${parts.year}-${parts.month}-${parts.day}`
}

/** Today in Vietnam. */
export function vnToday(): string {
  return vnDateOf(new Date())
}

/** A calendar date shifted by whole days (pure calendar arithmetic, no time zone involved). */
export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}
