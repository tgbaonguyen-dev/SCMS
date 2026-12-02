import { env } from '@/config/env'
import { readStoredSession } from './sessionStorage'

/**
 * Matches backend SCMS.Api.Middleware.ErrorResponse contract.
 */
export interface ApiErrorPayload {
  code?: string
  message?: string
  traceId?: string
  detail?: string
  title?: string
  retryAfterMinutes?: number
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly traceId?: string
  readonly retryAfterMinutes?: number
  readonly fieldErrors?: Record<string, string[]>

  constructor(params: {
    status: number
    code: string
    message: string
    traceId?: string
    retryAfterMinutes?: number
    fieldErrors?: Record<string, string[]>
  }) {
    super(params.message)
    this.name = 'ApiError'
    this.status = params.status
    this.code = params.code
    this.traceId = params.traceId
    this.retryAfterMinutes = params.retryAfterMinutes
    this.fieldErrors = params.fieldErrors
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  auth?: boolean
}

async function parseJsonSafely(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json') && !contentType.includes('application/problem+json')) {
    return null
  }
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function httpRequest<TResponse>(
  path: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const url = `${env.apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  }

  if (options.auth !== false) {
    const session = readStoredSession()
    if (session?.accessToken && !headers.Authorization) {
      headers.Authorization = `Bearer ${session.accessToken}`
    }
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: 'include',
      signal: options.signal,
    })
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Không thể kết nối máy chủ. Kiểm tra kết nối mạng và thử gửi lại.',
    })
  }

  const data = await parseJsonSafely(response)

  if (!response.ok) {
    const payload = (data && typeof data === 'object' ? data : {}) as ApiErrorPayload
    throw new ApiError({
      status: response.status,
      code: payload.code ?? `HTTP_${response.status}`,
      message: payload.message ?? payload.detail ?? payload.title ?? 'Yêu cầu thất bại. Vui lòng thử lại.',
      traceId: payload.traceId,
      retryAfterMinutes: payload.retryAfterMinutes,
      fieldErrors: payload.errors,
    })
  }

  return data as TResponse
}
