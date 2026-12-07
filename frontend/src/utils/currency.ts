/**
 * VND integer currency with dot thousands separator (e.g. 2.390.000 ₫).
 * Clamps negative/non-finite inputs to 0 ₫.
 */
export function formatVnd(amount: number): string {
  if (!Number.isFinite(amount)) return '0 ₫'
  const safe = Math.max(0, Math.round(amount))
  return `${safe.toLocaleString('vi-VN')} ₫`
}

/**
 * Signed VND integer currency supporting negative adjustment receipts (e.g. -500.000 ₫).
 * Guards NaN / non-finite inputs by returning '0 ₫'.
 */
export function formatSignedVnd(amount: number): string {
  if (!Number.isFinite(amount)) return '0 ₫'
  const rounded = Math.round(amount)
  if (rounded === 0) return '0 ₫'
  const sign = rounded < 0 ? '-' : ''
  return `${sign}${Math.abs(rounded).toLocaleString('vi-VN')} ₫`
}

/**
 * Formats a numeric string for live VND text inputs with dot thousands separators
 * (e.g. "1500000" -> "1.500.000"). Strips non-digit characters.
 */
export function formatVndInput(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  return Number(digits).toLocaleString('vi-VN')
}

/**
 * Parses a formatted VND input string (e.g. "1.500.000") back to an integer number.
 * Returns NaN when empty or invalid.
 */
export function parseVndInput(raw: string): number {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return Number.NaN
  return Number(digits)
}
