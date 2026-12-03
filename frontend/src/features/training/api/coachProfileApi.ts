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

export function getMyCoachProfile(signal: AbortSignal) {
  return httpRequest<CoachProfile>('/api/coaches/me/profile', { signal })
}

export function updateMyCoachProfile(
  userId: number,
  body: UpdateCoachProfileRequest,
  signal: AbortSignal,
) {
  return httpRequest<CoachProfile>(`/api/coaches/${userId}/profile`, { method: 'PUT', body, signal })
}
