export const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh'
export const VIETNAM_TIME_ZONE = VN_TIME_ZONE

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const VN_DATE_DISPLAY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/

/**
 * Current calendar date in Vietnam time (UTC+7) as 'YYYY-MM-DD'.
 */
export function todayIsoVn(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const m = parts.find((p) => p.type === 'month')?.value ?? '01'
  const d = parts.find((p) => p.type === 'day')?.value ?? '01'
  return `${y}-${m}-${d}`
}

/** Alias kept for backward compatibility. */
export const todayIso = todayIsoVn

/**
 * First day of the current month in Vietnam time (UTC+7) as 'YYYY-MM-DD'.
 */
export function firstDayOfMonthIsoVn(): string {
  const today = todayIsoVn()
  return `${today.slice(0, 7)}-01`
}

/**
 * Converts an ISO date ('YYYY-MM-DD') to Vietnamese display ('dd/mm/yyyy').
 */
export function isoDateToVnDisplay(iso?: string | null): string {
  if (!iso) return ''
  const match = iso.trim().match(DATE_ONLY_RE)
  if (!match) return ''
  return `${match[3]}/${match[2]}/${match[1]}`
}

/**
 * Parses a Vietnamese display date ('dd/mm/yyyy') into an ISO date ('YYYY-MM-DD').
 * Validates real calendar dates (e.g. rejects '31/02/2026') and returns null if invalid.
 */
export function vnDisplayToIsoDate(text?: string | null): string | null {
  if (!text) return null
  const match = text.trim().match(VN_DATE_DISPLAY_RE)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const check = new Date(Date.UTC(year, month - 1, day))
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Formats an ISO date ('YYYY-MM-DD'), ISO datetime, or Date as 'dd/mm/yyyy' in Vietnam time (UTC+7).
 */
export function formatDateVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  if (typeof isoOrDate === 'string' && DATE_ONLY_RE.test(isoOrDate.trim())) {
    return isoDateToVnDisplay(isoOrDate)
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')}`
}

/**
 * Formats an ISO datetime or Date as 'dd/mm/yyyy HH:mm' in Vietnam time (UTC+7), zero-padded, no seconds.
 */
export function formatDateTimeVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  if (typeof isoOrDate === 'string' && DATE_ONLY_RE.test(isoOrDate.trim())) {
    return formatDateVn(isoOrDate)
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIME_ZONE,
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
 * Formats an ISO datetime or Date as 'HH:mm' (24h) in Vietnam time (UTC+7).
 * Guards date-only 'YYYY-MM-DD' strings by returning '—'.
 */
export function formatTimeVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  if (typeof isoOrDate === 'string' && DATE_ONLY_RE.test(isoOrDate.trim())) {
    return '—'
  }
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  if (Number.isNaN(date.getTime())) return String(isoOrDate)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: VN_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${hour === '24' ? '00' : hour}:${minute}`
}

/**
 * Formats an ISO date/datetime or Date as Vietnamese weekday ('Thứ 2' .. 'Thứ 7', 'Chủ nhật').
 */
export function formatWeekdayVn(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return '—'
  const date =
    typeof isoOrDate === 'string'
      ? DATE_ONLY_RE.test(isoOrDate.trim())
        ? new Date(`${isoOrDate.trim()}T12:00:00+07:00`)
        : new Date(isoOrDate)
      : isoOrDate
  if (Number.isNaN(date.getTime())) return '—'
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: VN_TIME_ZONE,
    weekday: 'short',
  }).format(date)
  const map: Record<string, string> = {
    Mon: 'Thứ 2',
    Tue: 'Thứ 3',
    Wed: 'Thứ 4',
    Thu: 'Thứ 5',
    Fri: 'Thứ 6',
    Sat: 'Thứ 7',
    Sun: 'Chủ nhật',
  }
  return map[weekday] ?? '—'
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
  const today = new Date(`${todayIsoVn()}T00:00:00Z`)
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)
  return Math.max(0, Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000)))
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Monday ('YYYY-MM-DD') of the week containing `isoDate`. */
export function startOfWeekIso(isoDate: string): string {
  const day = new Date(`${isoDate}T00:00:00Z`).getUTCDay()
  return addDaysIso(isoDate, day === 0 ? -6 : 1 - day)
}

/** First day ('YYYY-MM-01') of the month `offset` months away from the month of `isoDate`. */
export function addMonthsIso(isoDate: string, offset: number): string {
  const [y, m] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + offset, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`
}

/** Whole weeks (Monday first) that cover the month of `isoDate`, as 'YYYY-MM-DD'. */
export function monthGridDays(isoDate: string): string[] {
  const first = addMonthsIso(isoDate, 0)
  const last = addDaysIso(addMonthsIso(isoDate, 1), -1)
  const end = addDaysIso(startOfWeekIso(last), 6)
  const days: string[] = []
  for (let day = startOfWeekIso(first); day <= end; day = addDaysIso(day, 1)) days.push(day)
  return days
}

/** Instant for a Vietnam-local date and 24h time. Vietnam has no daylight saving. */
export function vnDateTimeToIso(isoDate: string, time: string): string | null {
  if (!DATE_ONLY_RE.test(isoDate) || !TIME_RE.test(time)) return null
  return new Date(`${isoDate}T${time}:00+07:00`).toISOString()
}

/** Minutes after midnight for 'HH:mm' (24h), or null when it is not a valid time. */
export function timeToMinutes(time: string): number | null {
  const match = time.match(TIME_RE)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

/** Parses an hour or hour:minute draft as a 24-hour HH:mm value. */
export function normalizeTimeInput(value: string): string | null {
  const text = value.trim().replace(/^(\d{1,2})(\d{2})$/, '$1:$2')
  const match = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(text)
  if (!match) return null
  const time = `${match[1].padStart(2, '0')}:${(match[2] ?? '0').padStart(2, '0')}`
  return timeToMinutes(time) === null ? null : time
}

/** Live mask for a 'dd/mm/yyyy' text input: keeps digits and inserts the separators. */
export function maskVnDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}
