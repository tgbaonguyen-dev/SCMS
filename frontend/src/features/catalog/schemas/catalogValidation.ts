/**
 * Client checks mirroring the backend FluentValidation rules (UC20–UC22 data tables).
 * The server stays authoritative; these only give per-field feedback before sending.
 */
import type {
  CourseInput,
  CourseLevel,
  EquipmentInput,
  RoomEquipmentInput,
  RoomInput,
  SportInput,
} from '../types/catalog.types'

export type FieldErrors<K extends string> = Partial<Record<K, string>>

export type Validated<T, K extends string> =
  | { value: T; errors?: undefined }
  | { value?: undefined; errors: FieldErrors<K> }

function done<T, K extends string>(value: T, errors: FieldErrors<K>): Validated<T, K> {
  return Object.values(errors).some(Boolean) ? { errors } : { value }
}

function required(value: string, max: number, label: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed) return `${label} không được để trống.`
  if (trimmed.length > max) return `${label} không được vượt quá ${max.toLocaleString('vi-VN')} ký tự.`
}

function optional(value: string, max: number, label: string): string | undefined {
  if (value.trim().length > max) return `${label} không được vượt quá ${max.toLocaleString('vi-VN')} ký tự.`
}

/** Integer within [min, max]; undefined when the text is not one. */
export function parseWhole(text: string, min: number, max: number): number | undefined {
  if (!/^\d+$/.test(text.trim())) return
  const value = Number(text.trim())
  if (value >= min && value <= max) return value
}

// Values already stored are accepted unchanged, so older records stay editable.
function imageUrlError(url: string, stored: readonly string[]): string | undefined {
  if (url.length > 1000) return 'Đường dẫn ảnh không được vượt quá 1.000 ký tự.'
  if (!stored.includes(url) && !/^(https?:\/\/|\/)\S+$/i.test(url)) {
    return 'Đường dẫn ảnh phải bắt đầu bằng http://, https:// hoặc /.'
  }
}

export interface SportDraft {
  name: string
  description: string
  imageUrl: string
}

export function validateSport(
  draft: SportDraft,
  storedImageUrl?: string | null,
): Validated<SportInput, keyof SportDraft> {
  const imageUrl = draft.imageUrl.trim()
  return done(
    {
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      imageUrl: imageUrl || null,
    },
    {
      name: required(draft.name, 150, 'Tên môn học'),
      description: optional(draft.description, 2000, 'Mô tả'),
      imageUrl: imageUrl ? imageUrlError(imageUrl, storedImageUrl ? [storedImageUrl] : []) : undefined,
    },
  )
}

export interface RoomDraft {
  name: string
  roomType: string
  capacity: string
  areaM2: string
  location: string
  description: string
  /** One URL per line. */
  imageUrls: string
  sportIds: number[]
  status: RoomInput['status']
}

export function validateRoom(
  draft: RoomDraft,
  storedImageUrls: readonly string[] = [],
): Validated<RoomInput, keyof RoomDraft> {
  const capacity = parseWhole(draft.capacity, 1, 500)
  const areaText = draft.areaM2.trim().replace(',', '.')
  const area = areaText ? Number(areaText) : null
  const areaValid = !areaText || (/^\d+(\.\d{1,2})?$/.test(areaText) && area! > 0 && area! <= 100000)
  const imageUrls = draft.imageUrls.split('\n').map((url) => url.trim()).filter(Boolean)
  return done(
    {
      name: draft.name.trim(),
      roomType: draft.roomType.trim(),
      capacity: capacity ?? 0,
      areaM2: area,
      location: draft.location.trim() || null,
      description: draft.description.trim() || null,
      imageUrls,
      sportIds: draft.sportIds,
      status: draft.status,
    },
    {
      name: required(draft.name, 150, 'Tên phòng'),
      roomType: required(draft.roomType, 150, 'Loại phòng'),
      capacity: capacity === undefined ? 'Sức chứa phải là số nguyên từ 1 đến 500.' : undefined,
      areaM2: areaValid ? undefined : 'Diện tích là số dương, tối đa 2 chữ số thập phân, không quá 100.000.',
      location: optional(draft.location, 150, 'Vị trí'),
      description: optional(draft.description, 2000, 'Mô tả'),
      imageUrls: imageUrls.length > 10 ? 'Phòng chỉ được gắn tối đa 10 ảnh.'
        : imageUrls.map((url) => imageUrlError(url, storedImageUrls)).find(Boolean),
      sportIds: draft.sportIds.length ? undefined : 'Phải chọn ít nhất một môn phù hợp.',
    },
  )
}

export interface EquipmentLineDraft {
  equipmentId: number
  totalQty: string
  brokenQty: string
}

export interface EquipmentLineErrors {
  totalQty?: string
  brokenQty?: string
}

export function validateEquipmentLines(drafts: EquipmentLineDraft[]): {
  items?: RoomEquipmentInput[]
  errors: Record<number, EquipmentLineErrors>
  duplicated: boolean
} {
  const errors: Record<number, EquipmentLineErrors> = {}
  const items = drafts.map((draft) => {
    const totalQty = parseWhole(draft.totalQty, 1, 9999)
    const brokenQty = parseWhole(draft.brokenQty, 0, 9999)
    const line: EquipmentLineErrors = {}
    if (totalQty === undefined) line.totalQty = 'Số lượng tổng phải từ 1 đến 9.999.'
    if (brokenQty === undefined) line.brokenQty = 'Số đang hỏng phải là số nguyên không âm.'
    else if (totalQty !== undefined && brokenQty > totalQty) {
      line.brokenQty = 'Số đang hỏng không được vượt số lượng tổng.'
    }
    if (line.totalQty || line.brokenQty) errors[draft.equipmentId] = line
    return { equipmentId: draft.equipmentId, totalQty: totalQty ?? 0, brokenQty: brokenQty ?? 0 }
  })
  const duplicated = new Set(drafts.map((draft) => draft.equipmentId)).size !== drafts.length
  return { items: duplicated || Object.keys(errors).length ? undefined : items, errors, duplicated }
}

export function validateEquipment(
  draft: EquipmentInput,
): Validated<EquipmentInput, keyof EquipmentInput> {
  return done(
    { name: draft.name.trim(), category: draft.category.trim(), unit: draft.unit.trim() },
    {
      name: required(draft.name, 150, 'Tên thiết bị'),
      category: required(draft.category, 150, 'Nhóm thiết bị'),
      unit: required(draft.unit, 50, 'Đơn vị tính'),
    },
  )
}

export interface CourseDraft {
  sportId: string
  name: string
  level: CourseLevel | ''
  standardSessions: string
  minStudents: string
  learningOutcomes: string
  syllabus: string
  suggestedPrice: string
}

export function validateCourse(draft: CourseDraft): Validated<CourseInput, keyof CourseDraft> {
  const sportId = parseWhole(draft.sportId, 1, 2_147_483_647)
  const sessions = parseWhole(draft.standardSessions, 1, 100)
  const minStudents = draft.minStudents.trim() ? parseWhole(draft.minStudents, 1, 32767) : null
  const price = parseWhole(draft.suggestedPrice, 0, Number.MAX_SAFE_INTEGER)
  return done(
    {
      sportId: sportId ?? 0,
      name: draft.name.trim(),
      level: draft.level || null,
      standardSessions: sessions ?? 0,
      minStudents: minStudents ?? null,
      learningOutcomes: draft.learningOutcomes.trim(),
      syllabus: draft.syllabus.trim(),
      suggestedPrice: price ?? 0,
    },
    {
      sportId: sportId === undefined ? 'Chọn môn học.' : undefined,
      name: required(draft.name, 150, 'Tên khóa học'),
      standardSessions: sessions === undefined ? 'Số buổi chuẩn phải là số nguyên từ 1 đến 100.' : undefined,
      minStudents: minStudents === undefined ? 'Sĩ số tối thiểu phải là số nguyên từ 1.' : undefined,
      learningOutcomes: required(draft.learningOutcomes, 2000, 'Mục tiêu đầu ra'),
      syllabus: required(draft.syllabus, 10000, 'Đề cương'),
      suggestedPrice: price === undefined ? 'Giá gợi ý là số nguyên VND không âm, không nhập dấu phân cách.' : undefined,
    },
  )
}
