/**
 * Turns an authoritative record back into a write body, and compares the editable content of two
 * reads. The API has no version or ETag, so this only detects changes saved before the read.
 */
import { ApiError } from '@/lib/http/httpClient'
import type {
  CourseDto,
  CourseInput,
  EquipmentDto,
  EquipmentInput,
  RoomInput,
  RoomListItemDto,
  SportDto,
  SportInput,
} from '../types/catalog.types'

export const toSportInput = (sport: SportDto): SportInput => ({
  name: sport.name,
  description: sport.description ?? null,
  imageUrl: sport.imageUrl ?? null,
})

export const toRoomInput = (room: RoomListItemDto): RoomInput => ({
  name: room.name,
  roomType: room.roomType,
  capacity: room.capacity,
  areaM2: room.areaM2 ?? null,
  location: room.location ?? null,
  description: room.description ?? null,
  imageUrls: room.imageUrls,
  sportIds: room.sports.map((sport) => sport.id),
  status: room.status,
})

export const toCourseInput = (course: CourseDto): CourseInput => ({
  sportId: course.sportId,
  name: course.name,
  level: course.level ?? null,
  standardSessions: course.standardSessions,
  minStudents: course.minStudents ?? null,
  learningOutcomes: course.learningOutcomes,
  syllabus: course.syllabus,
  suggestedPrice: course.suggestedPrice,
})

export const toEquipmentInput = (equipment: EquipmentDto): EquipmentInput => ({
  name: equipment.name,
  category: equipment.category,
  unit: equipment.unit,
})

// Only what a form can change is compared. Course status and class count are not sent by the PUT.
export const sameCourseContent = (a: CourseDto, b: CourseDto) =>
  JSON.stringify(toCourseInput(a)) === JSON.stringify(toCourseInput(b))

export const sameEquipmentContent = (a: EquipmentDto, b: EquipmentDto) =>
  JSON.stringify(toEquipmentInput(a)) === JSON.stringify(toEquipmentInput(b))

// Status is left out of both: a form never changes it, it is carried over from the latest read.
export const sameSportContent = (a: SportDto, b: SportDto) =>
  JSON.stringify(toSportInput(a)) === JSON.stringify(toSportInput(b))

export const sameRoomContent = (a: RoomListItemDto, b: RoomListItemDto) => {
  const content = (room: RoomListItemDto) => {
    const input = toRoomInput(room)
    return JSON.stringify({ ...input, status: undefined, sportIds: [...input.sportIds].sort((x, y) => x - y) })
  }
  return content(a) === content(b)
}

/** The server no longer matches what the screen shows (record gone, or a conflicting write). */
export const isOutdated = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.status === 409)
