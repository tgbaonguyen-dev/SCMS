/**
 * Date helpers for the Vietnam business calendar (SRS Table 2-8 and NFR-8: dd/mm/yyyy, UTC+7).
 * Every "today" and every display must use Asia/Ho_Chi_Minh, never the browser's own time zone:
 * a browser in Pacific/Auckland is already on the next calendar day while it is still evening in Vietnam.
 */
export const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'
/** Same value under the name PR #84 exports, so both branches can merge without touching callers. */
export const VIETNAM_TIME_ZONE = VN_TIME_ZONE

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: VN_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function vnParts(date: Date): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of partsFormatter.formatToParts(date)) out[part.type] = part.value
  return out
}

/** dd/mm/yyyy. A plain `YYYY-MM-DD` is a calendar date and is formatted without any time-zone shift. */
export function formatDateVn(isoOrDate: string | Date | null | undefined): string {
  if (isoOrDate === null || isoOrDate === undefined || isoOrDate === '') return '—'
  if (typeof isoOrDate === 'string') {
    const m = DATE_ONLY_RE.exec(isoOrDate)
    if (m) return `${m[3]}/${m[2]}/${m[1]}`
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const p = vnParts(date)
  return `${p.day}/${p.month}/${p.year}`
}

/** dd/mm/yyyy HH:mm (24h) in Vietnam time. */
export function formatDateTimeVn(isoOrDate: string | Date | null | undefined): string {
  if (isoOrDate === null || isoOrDate === undefined || isoOrDate === '') return '—'
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const p = vnParts(date)
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`
}

/** HH:mm (24h) in Vietnam time. */
export function formatTimeVn(isoOrDate: string | Date | null | undefined): string {
  if (isoOrDate === null || isoOrDate === undefined || isoOrDate === '') return '—'
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const p = vnParts(date)
  return `${p.hour}:${p.minute}`
}

/** Today's Vietnam calendar date as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const p = vnParts(now)
  return `${p.year}-${p.month}-${p.day}`
}

/** Calendar arithmetic on YYYY-MM-DD, independent of any time zone. */
export function addDaysIso(isoDate: string, days: number): string {
  const m = DATE_ONLY_RE.exec(isoDate)
  if (!m) return isoDate
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days))
  return d.toISOString().slice(0, 10)
}

/** Whole days from today (Vietnam date) to the given YYYY-MM-DD date, never negative. */
export function diffDaysFromToday(isoDate: string): number {
  const t = DATE_ONLY_RE.exec(todayIso())
  const m = DATE_ONLY_RE.exec(isoDate)
  if (!t || !m) return 0
  const today = Date.UTC(Number(t[1]), Number(t[2]) - 1, Number(t[3]))
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Math.max(0, Math.round((target - today) / (24 * 60 * 60 * 1000)))
}
