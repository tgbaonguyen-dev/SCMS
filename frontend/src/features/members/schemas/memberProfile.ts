import { isPastOrTodayDate, isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'
import { todayIso } from '@/utils/date'
import type { MemberProfileInput } from '../types/members'

export function validateMemberProfile(form: MemberProfileInput) {
  const errors: Partial<Record<keyof MemberProfileInput, string>> = {}
  if (!isValidFullName(form.fullName)) errors.fullName = 'Nhập họ tên từ 2 đến 100 ký tự.'
  if (form.phone && !isValidVietnamPhone(form.phone)) errors.phone = 'Nhập 10 chữ số bắt đầu bằng 0.'
  if (!isPastOrTodayDate(form.dateOfBirth)) errors.dateOfBirth = 'Nhập ngày sinh hợp lệ.'
  if (!form.gender) errors.gender = 'Chọn giới tính.'
  if (form.trainingGoal.trim().length > 2000) errors.trainingGoal = 'Tối đa 2.000 ký tự.'

  const today = todayIso()
  const cutoff = String(Number(today.slice(0, 4)) - 16) + today.slice(4)
  const needsContact = Boolean(form.dateOfBirth && form.dateOfBirth > cutoff)
  if (needsContact || form.emergencyContactName.trim()) {
    if (!isValidFullName(form.emergencyContactName)) {
      errors.emergencyContactName = needsContact
        ? 'Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.'
        : 'Nhập họ tên từ 2 đến 100 ký tự.'
    }
  }
  if ((needsContact || form.emergencyContactPhone) && !isValidVietnamPhone(form.emergencyContactPhone)) {
    errors.emergencyContactPhone = 'Nhập số liên hệ gồm 10 chữ số bắt đầu bằng 0.'
  }
  return errors
}
