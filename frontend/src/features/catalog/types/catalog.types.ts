/**
 * Catalog DTOs (UC20–UC22). Shapes mirror the backend controllers under
 * SCMS.Api/Controllers/Catalog; IDs stay numeric at the model boundary.
 */

export type ActiveStatus = 'ACTIVE' | 'INACTIVE'
export type CourseStatus = 'ACTIVE' | 'DISCONTINUED'
export type CourseLevel = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED'

export interface SportDto {
  id: number
  name: string
  description?: string | null
  imageUrl?: string | null
  status: ActiveStatus
  courseCount: number
  createdAt: string
  updatedAt: string
}

export interface SportInput {
  name: string
  description: string | null
  imageUrl: string | null
}

export interface RoomSportDto {
  id: number
  name: string
  status: ActiveStatus
}

export interface RoomEquipmentDto {
  equipmentId: number
  equipmentName: string
  category: string
  unit: string
  totalQty: number
  brokenQty: number
}

export interface RoomClosureSummaryDto {
  id: number
  closureType: 'MAINTENANCE' | 'EVENT' | 'OTHER'
  startsAt: string
  endsAt: string
  note?: string | null
  status: string
}

export interface RoomListItemDto {
  id: number
  name: string
  roomType: string
  capacity: number
  areaM2?: number | null
  location?: string | null
  description?: string | null
  imageUrls: string[]
  status: ActiveStatus
  sports: RoomSportDto[]
  equipments: RoomEquipmentDto[]
  createdAt: string
  updatedAt: string
}

/** GET /api/rooms/{id}. `closures` holds only closures that are still ACTIVE. */
export interface RoomDetailDto extends RoomListItemDto {
  closures: RoomClosureSummaryDto[]
}

export interface RoomInput {
  name: string
  roomType: string
  capacity: number
  areaM2: number | null
  location: string | null
  description: string | null
  imageUrls: string[]
  sportIds: number[]
  status: ActiveStatus
}

export interface RoomEquipmentInput {
  equipmentId: number
  totalQty: number
  brokenQty: number
}

export interface EquipmentDto {
  id: number
  name: string
  category: string
  unit: string
  createdAt: string
  updatedAt: string
}

export interface EquipmentInput {
  name: string
  category: string
  unit: string
}

export interface CourseDto {
  id: number
  sportId: number
  sportName: string
  name: string
  level?: CourseLevel | null
  standardSessions: number
  minStudents?: number | null
  learningOutcomes: string
  syllabus: string
  suggestedPrice: number
  status: CourseStatus
  classCount: number
  createdAt: string
  updatedAt: string
}

export interface CourseInput {
  sportId: number
  name: string
  level: CourseLevel | null
  standardSessions: number
  minStudents: number | null
  learningOutcomes: string
  syllabus: string
  suggestedPrice: number
}

export const COURSE_LEVELS: Record<CourseLevel, string> = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Trung cấp',
  ADVANCED: 'Nâng cao',
}
