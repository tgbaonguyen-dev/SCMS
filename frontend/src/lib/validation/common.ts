/**
 * SRS Table 2-8 — Shared input validation helpers:
 * - Password: 8–64 chars, at least 1 letter and 1 digit
 * - Full name: 2–100 chars, Vietnamese letters and spaces
 * - Email: required login identifier, valid format, max 254 chars (normalized lowercase)
 * - OTP: exactly 6 digits
 */

const PASSWORD_HAS_LETTER = /[A-Za-z]/
const PASSWORD_HAS_DIGIT = /\d/
const FULL_NAME_REGEX = /^[\p{L}\p{M}\s]+$/u
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const OTP_REGEX = /^\d{6}$/
const VN_PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/

export function isValidPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 64 &&
    PASSWORD_HAS_LETTER.test(password) &&
    PASSWORD_HAS_DIGIT.test(password)
  )
}

export function isValidFullName(name: string): boolean {
  const trimmed = name.trim()
  return trimmed.length >= 2 && trimmed.length <= 100 && FULL_NAME_REGEX.test(trimmed)
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email)
  return normalized.length > 0 && normalized.length <= 254 && EMAIL_REGEX.test(normalized)
}

export function isValidOtp(otp: string): boolean {
  return OTP_REGEX.test(otp.trim())
}

export function isPastOrTodayDate(isoDate: string): boolean {
  if (!isoDate) return false
  const parsed = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return false
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  return parsed <= today
}

export function isValidOptionalPhone(phone: string): boolean {
  const cleaned = phone.trim().replace(/[\s.-]/g, '')
  if (!cleaned) return true
  return VN_PHONE_REGEX.test(cleaned)
}

export function calculateAge(isoDate: string): number | null {
  if (!isoDate) return null
  const dob = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(dob.getTime())) return null
  const today = new Date()
  let age = today.getFullYear() - dob.getFullYear()
  const monthDiff = today.getMonth() - dob.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1
  }
  return age
}
