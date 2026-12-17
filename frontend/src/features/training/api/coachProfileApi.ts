import type { CoachReviewSummaryDto } from './staffTrainingApi'
import { httpRequest } from '@/lib/http/httpClient'

export interface UpdateCoachProfileRequest {
  avatarUrl: string | null
  bio: string | null
  yearsExperience: number | null
  specialties: string | null
  certifications: string[]
}

export interface CoachProfile extends UpdateCoachProfileRequest {
  userId: number
  email: string
  fullName: string
  updatedAt: string
}

export function getCoachProfile(userId: number, signal: AbortSignal) {
  return httpRequest<CoachProfile>(`/api/coaches/${userId}/profile`, { signal })
}

export function getCoachProfileRating(userId: number, signal: AbortSignal) {
  return httpRequest<CoachReviewSummaryDto>(`/api/coaches/${userId}/reviews/summary`, { signal })
}

export function updateCoachProfile(
  userId: number,
  body: UpdateCoachProfileRequest,
  signal: AbortSignal,
) {
  return httpRequest<CoachProfile>(`/api/coaches/${userId}/profile`, { method: 'PUT', body, signal })
}
