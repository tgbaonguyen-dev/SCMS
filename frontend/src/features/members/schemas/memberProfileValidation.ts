import { isValidFullName } from '@/lib/validation/common'
import { isValidVietnamPhone } from '@/lib/validation/phone'

export const PROFILE_TEXT_MAX_LENGTH = 2000

export interface MemberProfileFormValues {
  fullName: string
  dateOfBirth: string
  phone: string
  trainingGoal: string
  injuryNotes: string
  emergencyContactName: string
  emergencyContactPhone: string
  /** Left out when the update does not send the declaration, so a stored note is not checked. */
  healthNotes?: string
}

export type MemberProfileFieldErrors = Partial<Record<keyof MemberProfileFormValues, string>>

/** Today in Vietnam time (yyyy-mm-dd), the calendar the backend uses for the age rule. */
export function todayVietnamIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
}

/** FR-1.5, same comparison as ProfileService: born after the day 16 years ago. */
export function isUnder16(dateOfBirth: string): boolean {
  const today = todayVietnamIso()
  const cutoff = `${Number(today.slice(0, 4)) - 16}${today.slice(4)}`
  return dateOfBirth !== '' && dateOfBirth > cutoff
}

const isName = (value: string) => isValidFullName(value.normalize('NFC'))

export function validateEmergencyContact(
  values: Pick<MemberProfileFormValues, 'emergencyContactName' | 'emergencyContactPhone'>,
  required: boolean,
) {
  const errors: Partial<Record<keyof typeof values, string>> = {}
  const contactName = values.emergencyContactName.trim()
  const contactPhone = values.emergencyContactPhone.trim()
  const missingContact = 'Thành viên dưới 16 tuổi cần có người liên hệ khẩn cấp.'
  if (required && !contactName) errors.emergencyContactName = missingContact
  else if (contactName && !isName(contactName)) {
    errors.emergencyContactName = 'Họ tên từ 2 đến 100 ký tự, chỉ gồm chữ cái và khoảng trắng.'
  }
  if (required && !contactPhone) errors.emergencyContactPhone = missingContact
  else if (contactPhone && !isValidVietnamPhone(contactPhone)) {
    errors.emergencyContactPhone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.'
  }
  return errors
}

/** UC07 input data table. */
export function validateMemberProfile(values: MemberProfileFormValues): MemberProfileFieldErrors {
  const errors: MemberProfileFieldErrors = validateEmergencyContact(values, isUnder16(values.dateOfBirth))

  if (!isName(values.fullName)) {
    errors.fullName = 'Họ tên từ 2 đến 100 ký tự, chỉ gồm chữ cái và khoảng trắng.'
  }
  if (!values.dateOfBirth || values.dateOfBirth > todayVietnamIso()) {
    errors.dateOfBirth = 'Ngày sinh không hợp lệ hoặc nằm ở tương lai.'
  }
  if (values.phone.trim() && !isValidVietnamPhone(values.phone)) {
    errors.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0.'
  }
  for (const field of ['trainingGoal', 'injuryNotes', 'healthNotes'] as const) {
    if ((values[field]?.length ?? 0) > PROFILE_TEXT_MAX_LENGTH) errors[field] = 'Tối đa 2.000 ký tự.'
  }

  return errors
}
