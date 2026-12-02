import {
  isPastOrTodayDate,
  isValidEmail,
  isValidFullName,
  isValidPassword,
} from '@/lib/validation/common'
import { isValidVietnamPhone, normalizePhoneNumber } from '@/lib/validation/phone'
import type {
  ChangePasswordErrors,
  ChangePasswordValues,
  RegisterInfoErrors,
  RegisterInfoValues,
  SetPasswordErrors,
  SetPasswordValues,
} from '../types/auth.types'

/**
 * UC01 Step 1 validation (Table 2-10 & Table 2-8)
 */
export function validateRegisterInfo(values: RegisterInfoValues): {
  isValid: boolean
  normalizedPhone: string
  errors: RegisterInfoErrors
} {
  const errors: RegisterInfoErrors = {}
  const normalizedPhone = normalizePhoneNumber(values.phone)

  if (!values.fullName.trim()) {
    errors.fullName = 'Vui lòng nhập họ và tên.'
  } else if (!isValidFullName(values.fullName)) {
    errors.fullName = 'Họ tên dài 2–100 ký tự, chỉ gồm chữ cái và khoảng trắng.'
  }

  if (!normalizedPhone) {
    errors.phone = 'Vui lòng nhập số điện thoại.'
  } else if (!isValidVietnamPhone(normalizedPhone)) {
    errors.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.'
  }

  if (!values.dateOfBirth) {
    errors.dateOfBirth = 'Vui lòng chọn ngày sinh.'
  } else if (!isPastOrTodayDate(values.dateOfBirth)) {
    errors.dateOfBirth = 'Ngày sinh không được ở tương lai.'
  }

  if (!values.gender) {
    errors.gender = 'Vui lòng chọn giới tính.'
  }

  if (values.email.trim() && !isValidEmail(values.email)) {
    errors.email = 'Email không đúng định dạng.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    normalizedPhone,
    errors,
  }
}

/**
 * UC02 / UC05 Step 1 phone-only validation
 */
export function validatePhoneStep(rawPhone: string): {
  isValid: boolean
  normalizedPhone: string
  error?: string
} {
  const normalizedPhone = normalizePhoneNumber(rawPhone)
  if (!normalizedPhone) {
    return { isValid: false, normalizedPhone, error: 'Vui lòng nhập số điện thoại.' }
  }
  if (!isValidVietnamPhone(normalizedPhone)) {
    return {
      isValid: false,
      normalizedPhone,
      error: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.',
    }
  }
  return { isValid: true, normalizedPhone }
}

/**
 * UC01 / UC02 / UC05 Step 3 set new password validation
 */
export function validateSetPassword(values: SetPasswordValues): {
  isValid: boolean
  errors: SetPasswordErrors
} {
  const errors: SetPasswordErrors = {}

  if (!values.password) {
    errors.password = 'Vui lòng nhập mật khẩu mới.'
  } else if (!isValidPassword(values.password)) {
    errors.password = 'Mật khẩu dài 8–64 ký tự, gồm ít nhất một chữ cái và một chữ số.'
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu.'
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

/**
 * UC06 Change password validation (Table 2-19)
 */
export function validateChangePassword(values: ChangePasswordValues): {
  isValid: boolean
  errors: ChangePasswordErrors
} {
  const errors: ChangePasswordErrors = {}

  if (!values.currentPassword) {
    errors.currentPassword = 'Vui lòng nhập mật khẩu hiện tại.'
  }

  if (!values.newPassword) {
    errors.newPassword = 'Vui lòng nhập mật khẩu mới.'
  } else if (!isValidPassword(values.newPassword)) {
    errors.newPassword = 'Mật khẩu dài 8–64 ký tự, gồm ít nhất một chữ cái và một chữ số.'
  } else if (values.currentPassword && values.newPassword === values.currentPassword) {
    errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.'
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.'
  } else if (values.confirmPassword !== values.newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}
