import { httpRequest } from '@/lib/http/httpClient'
import type { LoginRequest, LoginResponse } from '../types/auth.types'

/**
 * UC03 - Login endpoint.
 * Keep contract aligned with backend OpenAPI (/openapi/v1.json) once auth endpoints are published.
 */
export function loginApi(payload: LoginRequest, signal?: AbortSignal): Promise<LoginResponse> {
  return httpRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: payload,
    auth: false,
    signal,
  })
}

/**
 * UC04 - Logout endpoint (FR-1.22, NFR-14).
 * Revokes only the current device session (cookie/token) without affecting other devices.
 */
export function logoutApi(signal?: AbortSignal): Promise<void> {
  return httpRequest<void>('/api/auth/logout', {
    method: 'POST',
    signal,
  })
}
