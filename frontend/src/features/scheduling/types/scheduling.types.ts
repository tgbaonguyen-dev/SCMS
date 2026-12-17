export const CLASS_LEVEL = {
  Basic: 'Cơ bản',
  Intermediate: 'Trung cấp',
  Advanced: 'Nâng cao',
} as const

export type ClassLevel = (typeof CLASS_LEVEL)[keyof typeof CLASS_LEVEL]

export interface ClassSyllabusWeek {
  label: string
  content: string
}

export interface ClassPreviewSession {
  index: number
  dayLabel: string
  dateIso: string
  timeRange: string
  roomName: string
}

export interface OpenClassItem {
  id: string
  name: string
  sportId?: string
  sportName: string
  courseId?: string
  courseName: string
  level: ClassLevel
  totalSessions: number
  priceVnd: number
  refundDeadline?: string | null
  capacity: number
  enrolledCount: number
  seatBadge?: 'AVAILABLE' | 'ALMOST_FULL' | 'FULL' | string
  startDateIso: string
  scheduleRuleLabel: string
  daysOfWeek: number[]
  startTime: string
  endTime: string
  roomName: string
  roomLocation: string
  roomCapacity?: number
  roomEquipmentSummary: string
  coachId?: string
  coachName: string
  coachRating: number | null
  coachReviewCount: number
  coachBio: string
  outcome: string
  syllabus: ClassSyllabusWeek[]
  previewSessions: ClassPreviewSession[]
}

export interface MemberClassSession {
  id: string
  enrollmentId: string
  classId: string
  className: string
  sportName: string
  sessionNumber: number
  totalSessions: number
  dateIso: string
  dayOfWeek: number
  startTime: string
  endTime: string
  roomName: string
  coachName: string
  isSubstituteCoach?: boolean
  status: 'Scheduled' | 'Completed' | 'Cancelled'
}

export interface MemberEnrollment {
  classStatus?: string
  id: string
  classId: string
  className: string
  sportName: string
  coachName: string
  roomName: string
  scheduleRuleLabel: string
  startDateIso: string
  pricePaidVnd: number
  hasStarted: boolean
  refundDeadline?: string | null
  status: 'Enrolled' | 'Cancelled' | 'Transferred'
}

export interface CancelledClassChoiceItem {
  id: string
  className: string
  sportName: string
  courseName: string
  /** Amount the server recognizes as paid for the cancelled class; null when the server did not send it. */
  paidAmountVnd: number | null
  /** Whole days left until the server-side choice deadline; null when the server sent no deadline. */
  daysLeftToChoose: number | null
  choiceDeadlineIso?: string
  cancelledReason: string
  status: 'PendingChoice' | 'PendingRefund' | 'Transferred'
  transferredToClassName?: string
}
