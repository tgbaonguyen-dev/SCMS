import { isValidEmail, normalizeEmail } from '@/lib/validation/common'
import type { LoginFieldErrors, LoginFormValues } from '../types/auth.types'

export interface LoginValidationResult {
  isValid: boolean
  normalizedEmail: string
  errors: LoginFieldErrors
}

/**
 * UC03 Input Validation (Table 2-14 & Table 2-8):
 * - Email: required, valid format, normalized lowercase
 * - Password: required, non-empty
 */
export function validateLoginForm(values: LoginFormValues): LoginValidationResult {
  const errors: LoginFieldErrors = {}
  const normalizedEmail = normalizeEmail(values.email)

  if (!normalizedEmail) {
    errors.email = 'Vui lòng nhập địa chỉ email.'
  } else if (!isValidEmail(normalizedEmail)) {
    errors.email = 'Địa chỉ email không đúng định dạng.'
  }

  if (!values.password.trim()) {
    errors.password = 'Vui lòng nhập mật khẩu.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    normalizedEmail,
    errors,
  }
}
