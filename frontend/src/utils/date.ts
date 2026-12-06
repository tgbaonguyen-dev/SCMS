export const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh'

/**
 * Formats an ISO date ("yyyy-MM-dd"), ISO datetime, or Date as dd/mm/yyyy in Vietnam time (UTC+7).
 */
export function formatDateVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  if (typeof isoOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim())) {
    const [y, m, d] = isoOrDate.trim().split('-')
    return `${d}/${m}/${y}`
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VIETNAM_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')}`
}

/**
 * Formats an ISO datetime or Date as dd/mm/yyyy HH:mm in Vietnam time (UTC+7), zero-padded, no seconds.
 */
export function formatDateTimeVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  if (typeof isoOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim())) {
    return formatDateVn(isoOrDate)
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VIETNAM_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('day')}/${get('month')}/${get('year')} ${hour}:${get('minute')}`
}

/**
 * Formats an ISO datetime or Date as HH:mm in Vietnam time (UTC+7).
 */
export function formatTimeVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VIETNAM_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${hour === '24' ? '00' : hour}:${minute}`
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days))
  const yy = date.getUTCFullYear()
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

export function diffDaysFromToday(isoDate: string): number {
  const today = new Date(`${todayIso()}T00:00:00Z`)
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)
  return Math.max(0, Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)))
}

/** Current calendar date in Vietnam time (UTC+7) as yyyy-MM-dd. */
export function todayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}
