/** Matches SCMS.Business.Services.Scheduling.Classes / Sessions DTOs. */

export type ClassStatus = 'DRAFT' | 'OPEN' | 'ONGOING' | 'FINISHED' | 'CANCELLED'

export interface ClassListItem {
  id: number
  courseId: number
  courseName: string
  sportId: number
  sportName: string
  name: string
  coachId: number
  coachName: string
  roomId: number
  roomName: string
  maxStudents: number
  /** Seats held by ENROLLED and PENDING_PAYMENT enrollments. */
  enrolledCount: number
  seatsLeft: number
  price: number
  startDate: string
  endDate: string
  /** ISO 8601 weekdays: 1 = Monday … 7 = Sunday. */
  daysOfWeek: number[]
  startTime: string
  endTime: string
  status: ClassStatus
}

export interface ClassSession {
  id: number
  seqNo: number
  startsAt: string
  endsAt: string
  roomId: number
  roomName: string
  coachId: number
  coachName: string
  isSubstitute: boolean
  status: string
  cancelReason?: string | null
}

/** Paid (ENROLLED) members only. Sensitive fields are absent unless the server allows them. */
export interface ClassRosterItem {
  enrollmentId: number
  memberId: number
  memberName: string
  memberCode: string
  status: string
  gender?: string | null
  age?: number | null
  trainingGoal?: string | null
  hasHealthFlag?: boolean | null
  injuryNote?: string | null
}

export interface ClassDetail extends ClassListItem {
  level?: string | null
  learningOutcomes?: string | null
  syllabus?: string | null
  cancelReason?: string | null
  sessions: ClassSession[]
  roster: ClassRosterItem[]
}

export interface EligibleRoom {
  id: number
  name: string
  roomType?: string | null
  capacity: number
  location?: string | null
}

export interface PreviewScheduleInput {
  courseId: number
  coachId: number
  roomId: number
  startDate: string
  daysOfWeek: number[]
  startTime: string
  endTime: string
}

export interface PreviewSlot {
  seqNo: number
  date: string
  startsAt: string
  endsAt: string
}

export type ScheduleConflictType = 'ROOM_CLOSURE' | 'ROOM_CONFLICT' | 'COACH_CONFLICT'

export interface ScheduleConflict {
  seqNo: number
  startsAt: string
  endsAt: string
  conflictType: ScheduleConflictType
  detail: string
}

export interface SchedulePreview {
  endDate: string
  sessions: PreviewSlot[]
  conflicts: ScheduleConflict[]
}

export interface CreateClassInput extends PreviewScheduleInput {
  name: string
  maxStudents: number
  price: number
}

export interface UpdateClassInput {
  name?: string
  price?: number
  maxStudents?: number
}

/** Matches SessionCalendarItemDto. */
export interface CalendarSession extends ClassSession {
  classId: number
  className: string
  courseName: string
  sportName: string
}

export interface SessionCalendarQuery {
  fromDate: string
  toDate: string
  roomId?: number
  coachId?: number
}

export interface RescheduleSessionInput {
  newStartsAt: string
  newEndsAt: string
  newRoomId: number
  isEmergency: boolean
  reason?: string
}

/** Matches RoomClosureDto. */
export interface RoomClosure {
  id: number
  roomId: number
  roomName: string
  closureType: string
  startsAt: string
  endsAt: string
  reason?: string | null
  status: string
}
