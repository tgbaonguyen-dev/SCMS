/**
 * SRS Table 2-8: Vietnamese mobile phone number
 * - Strip spaces and dots before validation
 * - Exactly 10 digits starting with 0 (e.g. 0912345678)
 */
const VIETNAM_PHONE_REGEX = /^0\d{9}$/

export function normalizePhoneNumber(raw: string): string {
  return raw.replace(/[\s.]/g, '').trim()
}

export function isValidVietnamPhone(raw: string): boolean {
  return VIETNAM_PHONE_REGEX.test(normalizePhoneNumber(raw))
}
