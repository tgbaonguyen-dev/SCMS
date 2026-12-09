export type ClosureType = 'MAINTENANCE' | 'EVENT' | 'OTHER'
export type ClosureStatus = 'ACTIVE' | 'CANCELLED'

export interface RoomClosureDto {
  id: number
  roomId: number
  roomName: string
  closureType: ClosureType
  startsAt: string
  endsAt: string
  reason?: string | null
  status: ClosureStatus
  createdBy: number
  createdAt: string
  pendingAffectedSessionCount: number
}

export interface HolidayClosureDto {
  id: number
  name: string
  startDate: string
  endDate: string
  createdBy: number
  createdAt: string
  pendingAffectedSessionCount: number
}

export interface AffectedSessionDto {
  sessionId: number
  classId: number
  className: string
  seqNo: number
  startsAt: string
  endsAt: string
  roomId: number
  roomName: string
  coachId: number
  coachName: string
  enrolledCount: number
}

export interface ClosureConflictPreviewDto {
  affectedSessions: AffectedSessionDto[]
}

export interface PreviewRoomClosureConflictsRequest {
  roomId: number
  startsAt: string
  endsAt: string
}

export interface CreateRoomClosureRequest {
  roomId: number
  closureType: ClosureType
  startsAt: string
  endsAt: string
  reason: string | null
}

export interface UpdateRoomClosureRequest {
  closureType: ClosureType
  startsAt: string
  endsAt: string
  reason: string | null
}

export interface PreviewHolidayClosureConflictsRequest {
  startDate: string
  endDate: string
}

export interface CreateHolidayClosureRequest {
  name: string
  startDate: string
  endDate: string
}

export interface UpdateHolidayClosureRequest {
  name: string
  startDate: string
  endDate: string
}

export interface PushHolidaySessionRequest {
  isEmergency: boolean
  reason?: string | null
}

export interface RescheduleSessionRequest {
  newStartsAt: string
  newEndsAt: string
  newRoomId: number
  isEmergency: boolean
  reason: string
}

export interface CancelSessionRequest {
  isEmergency: boolean
  reason: string
}
