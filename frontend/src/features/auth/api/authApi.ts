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
    signal,
  })
}
