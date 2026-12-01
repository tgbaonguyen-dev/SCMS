import { isValidVietnamPhone, normalizePhoneNumber } from '@/lib/validation/phone'
import type { LoginFieldErrors, LoginFormValues } from '../types/auth.types'

export interface LoginValidationResult {
  isValid: boolean
  normalizedPhone: string
  errors: LoginFieldErrors
}

/**
 * UC03 Input Validation (Table 2-14 & Table 2-8):
 * - Phone: required, 10 digits starting with 0 after stripping spaces/dots
 * - Password: required, non-empty
 */
export function validateLoginForm(values: LoginFormValues): LoginValidationResult {
  const errors: LoginFieldErrors = {}
  const normalizedPhone = normalizePhoneNumber(values.phone)

  if (!normalizedPhone) {
    errors.phone = 'Vui lòng nhập số điện thoại.'
  } else if (!isValidVietnamPhone(normalizedPhone)) {
    errors.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.'
  }

  if (!values.password.trim()) {
    errors.password = 'Vui lòng nhập mật khẩu.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    normalizedPhone,
    errors,
  }
}
