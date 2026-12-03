import { env } from '@/config/env'
import type { QueryParamValue } from '@/types/api.types'
import { readStoredSession } from './sessionStorage'

/**
 * Matches backend SCMS.Api.Middleware.ErrorResponse contract (docs/design/API-SPEC.md).
 */
export interface ApiErrorPayload {
  code?: string
  message?: string
  traceId?: string
  detail?: string
  title?: string
  retryAfterMinutes?: number
  retryAfterSeconds?: number
  attemptsRemaining?: number
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly traceId?: string
  readonly retryAfterMinutes?: number
  readonly retryAfterSeconds?: number
  readonly attemptsRemaining?: number
  readonly fieldErrors?: Record<string, string[]>

  constructor(params: {
    status: number
    code: string
    message: string
    traceId?: string
    retryAfterMinutes?: number
    retryAfterSeconds?: number
    attemptsRemaining?: number
    fieldErrors?: Record<string, string[]>
  }) {
    super(params.message)
    this.name = 'ApiError'
    this.status = params.status
    this.code = params.code
    this.traceId = params.traceId
    this.retryAfterMinutes = params.retryAfterMinutes
    this.retryAfterSeconds = params.retryAfterSeconds
    this.attemptsRemaining = params.attemptsRemaining
    this.fieldErrors = params.fieldErrors
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: Record<string, QueryParamValue>
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  auth?: boolean
}

export function buildQueryString(query?: Record<string, QueryParamValue>): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }
  const serialized = params.toString()
  return serialized ? `?${serialized}` : ''
}

function buildRequestUrl(path: string, query?: Record<string, QueryParamValue>): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  return `${env.apiBaseUrl}${normalizedPath}${buildQueryString(query)}`
}

function buildHeaders(options: RequestOptions, accept: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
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

  return headers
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

async function throwIfErrorResponse(response: Response): Promise<void> {
  if (response.ok) return
  const data = await parseJsonSafely(response)
  const payload = (data && typeof data === 'object' ? data : {}) as ApiErrorPayload
  throw new ApiError({
    status: response.status,
    code: payload.code ?? `HTTP_${response.status}`,
    message:
      payload.message ?? payload.detail ?? payload.title ?? 'Yêu cầu thất bại. Vui lòng thử lại.',
    traceId: payload.traceId,
    retryAfterMinutes:
      payload.retryAfterMinutes ??
      (typeof payload.retryAfterSeconds === 'number'
        ? Math.max(1, Math.ceil(payload.retryAfterSeconds / 60))
        : undefined),
    retryAfterSeconds: payload.retryAfterSeconds,
    attemptsRemaining: payload.attemptsRemaining,
    fieldErrors: payload.errors,
  })
}

export async function httpRequest<TResponse>(
  path: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const url = buildRequestUrl(path, options.query)
  const headers = buildHeaders(options, 'application/json')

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

  await throwIfErrorResponse(response)

  if (response.status === 204) {
    return undefined as TResponse
  }

  const data = await parseJsonSafely(response)
  return data as TResponse
}

export interface BlobDownloadResult {
  blob: Blob
  filename?: string
}

function extractFilenameFromHeader(header: string | null): string | undefined {
  if (!header) return undefined
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (utf8Match?.[1]) {
    return decodeURIComponent(utf8Match[1])
  }
  const basicMatch = /filename="?([^";]+)"?/i.exec(header)
  return basicMatch?.[1]
}

/**
 * Download binary files (e.g., QuestPDF A5 receipts from GET /api/invoices/{id}/pdf).
 */
export async function httpDownloadBlob(
  path: string,
  options: Omit<RequestOptions, 'body'> = {},
): Promise<BlobDownloadResult> {
  const url = buildRequestUrl(path, options.query)
  const headers = buildHeaders(options, 'application/pdf, application/octet-stream, */*')

  let response: Response
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      signal: options.signal,
    })
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Không thể kết nối máy chủ để tải tệp. Vui lòng thử lại.',
    })
  }

  await throwIfErrorResponse(response)

  const blob = await response.blob()
  const filename = extractFilenameFromHeader(response.headers.get('content-disposition'))
  return { blob, filename }
}
