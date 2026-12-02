import { isValidEmail, isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'
import type { StaffInput } from '../types/staff'

export function validateStaff(input: StaffInput, editing: boolean) {
  const errors: Partial<Record<keyof StaffInput, string>> = {}
  if (!isValidFullName(input.fullName)) errors.fullName = 'Nhập họ tên từ 2 đến 100 ký tự.'
  if (!editing && !isValidEmail(input.email)) errors.email = 'Nhập email hợp lệ, tối đa 254 ký tự.'
  if (input.phone && !isValidVietnamPhone(input.phone)) errors.phone = 'Nhập 10 chữ số bắt đầu bằng 0.'
  return errors
}
