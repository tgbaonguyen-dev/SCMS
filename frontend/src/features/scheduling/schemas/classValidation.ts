import { parseWhole } from '@/features/catalog/schemas/catalogValidation'
import { parseVndInput } from '@/utils/currency'
import { normalizeTimeInput, timeToMinutes, todayIsoVn, vnDisplayToIsoDate } from '@/utils/date'
import type { CreateClassInput, EligibleRoom } from '@/features/scheduling/types/classManagement.types'

export interface ClassDraft {
  courseId: string
  name: string
  coachId: string
  maxStudents: string
  price: string
  roomId: string
  /** 'dd/mm/yyyy' as typed. */
  startDate: string
  days: number[]
  startTime: string
  endTime: string
}

export type ClassDraftErrors = Partial<Record<keyof ClassDraft, string>>

export const MAX_CLASS_SIZE = 500

export const parseClassSize = (raw: string) => parseWhole(raw, 1, MAX_CLASS_SIZE) ?? null

export function shiftedEndTime(start: string, session: { startsAt: string; endsAt: string }): string {
  const minutes = timeToMinutes(start)
  if (minutes === null) return ''
  const duration = (Date.parse(session.endsAt) - Date.parse(session.startsAt)) / 60000
  const end = minutes + duration
  if (end >= 1440) return ''
  return [Math.floor(end / 60), end % 60].map(value => String(value).padStart(2, '0')).join(':')
}

/** Session length allowed for a class session, in minutes. */
export function sessionDurationError(startTime: string, endTime: string): string | undefined {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  if (start === null || end === null) return undefined
  return end - start < 30 || end - start > 240 ? 'Thời lượng buổi phải từ 30 đến 240 phút.' : undefined
}

export function validateClassDraft(
  draft: ClassDraft,
  rooms: readonly EligibleRoom[] | undefined,
): { errors: ClassDraftErrors; value?: CreateClassInput } {
  const errors: ClassDraftErrors = {}
  const name = draft.name.trim()
  const maxStudents = parseClassSize(draft.maxStudents)
  const price = parseVndInput(draft.price)
  const startDate = vnDisplayToIsoDate(draft.startDate)
  const startTime = normalizeTimeInput(draft.startTime)
  const endTime = normalizeTimeInput(draft.endTime)
  const room = rooms?.find((item) => String(item.id) === draft.roomId)

  if (!draft.courseId) errors.courseId = 'Chọn khóa học.'
  if (!name) errors.name = 'Nhập tên lớp.'
  else if (name.length > 150) errors.name = 'Tên lớp tối đa 150 ký tự.'
  if (!draft.coachId) errors.coachId = 'Chọn Huấn luyện viên.'
  if (maxStudents === null) errors.maxStudents = `Sĩ số phải là số nguyên từ 1 đến ${MAX_CLASS_SIZE}.`
  if (!Number.isSafeInteger(price)) errors.price = 'Nhập học phí, 0 là lớp miễn phí.'
  if (!room) errors.roomId = 'Chọn phòng phù hợp.'
  else if (maxStudents !== null && maxStudents > room.capacity) {
    errors.roomId = `Sĩ số vượt sức chứa phòng (tối đa ${room.capacity} người).`
  }
  if (!startDate) errors.startDate = 'Nhập ngày theo định dạng dd/mm/yyyy.'
  else if (startDate <= todayIsoVn()) errors.startDate = 'Ngày bắt đầu phải từ ngày mai trở đi.'
  if (!draft.days.length) errors.days = 'Chọn ít nhất một ngày trong tuần.'
  if (!startTime) errors.startTime = 'Nhập giờ dạng HH:mm (24 giờ).'
  if (!endTime) errors.endTime = 'Nhập giờ dạng HH:mm (24 giờ).'
  else if (startTime) errors.endTime = sessionDurationError(startTime, endTime)
  if (!errors.endTime) delete errors.endTime

  if (Object.keys(errors).length || !startTime || !endTime) return { errors }
  return {
    errors,
    value: {
      courseId: Number(draft.courseId),
      name,
      coachId: Number(draft.coachId),
      roomId: Number(draft.roomId),
      maxStudents: maxStudents!,
      price,
      startDate: startDate!,
      daysOfWeek: [...draft.days].sort((a, b) => a - b),
      startTime,
      endTime,
    },
  }
}
