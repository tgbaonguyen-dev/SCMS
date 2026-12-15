import { env } from '@/config/env'
import type { AuthSession } from '@/features/auth/types/auth.types'
import type { QueryParamValue } from '@/types/api.types'
import {
  getSessionVersion,
  invalidateSessionRequests,
  isSameSignIn,
  readStoredSession,
  writeStoredSession,
} from './sessionStorage'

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
  /** Set by the backend on a duplicate-email conflict when the email already belongs to a Member. */
  memberId?: number
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly traceId?: string
  readonly retryAfterMinutes?: number
  readonly retryAfterSeconds?: number
  readonly attemptsRemaining?: number
  readonly fieldErrors?: Record<string, string[]>
  readonly memberId?: number

  constructor(params: {
    status: number
    code: string
    message: string
    traceId?: string
    retryAfterMinutes?: number
    retryAfterSeconds?: number
    attemptsRemaining?: number
    fieldErrors?: Record<string, string[]>
    memberId?: number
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
    this.memberId = params.memberId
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

type RotatedTokens = Required<Pick<AuthSession, 'accessToken' | 'refreshToken' | 'expiresAt'>>

interface SessionRecovery {
  refresh: (token: string, signal: AbortSignal) => Promise<RotatedTokens>
  rotate: (session: AuthSession) => void
  expire: () => void
  requirePasswordChange: () => void
}

const REFRESH_LOCK = 'scms.auth.refresh'

let sessionRecovery: SessionRecovery | undefined
let refreshInFlight: { version: number; promise: Promise<string | undefined> } | undefined
let logoutVersion: number | undefined

export function configureSessionRecovery(recovery: SessionRecovery): () => void {
  sessionRecovery = recovery
  return () => {
    if (sessionRecovery === recovery) sessionRecovery = undefined
  }
}

/**
 * Serializes token rotation across tabs: the backend accepts each refresh token once.
 * `waited` is true when another holder had the lock first.
 * Browsers without Web Locks (including insecure origins) run the task directly.
 */
function withRefreshLock<T>(task: (waited: boolean) => Promise<T>): Promise<T> {
  const locks: LockManager | undefined = navigator.locks
  if (!locks) return task(false)
  return locks.request(REFRESH_LOCK, { ifAvailable: true },
    (lock) => lock ? task(false) : locks.request(REFRESH_LOCK, () => task(true)))
}

/**
 * Another tab's new pair can reach this tab's localStorage after its lock release or
 * response does. Resolves as soon as the stored pair differs, or after about one second.
 */
async function readReplacement(usedToken: string | undefined): Promise<AuthSession | null> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const latest = readStoredSession()
    if (latest?.refreshToken !== usedToken) return latest
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return readStoredSession()
}

function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

/**
 * One revocation attempt, plus at most one rotation and one more attempt when the access token
 * has expired. Resolves once the server no longer accepts this sign-in; rejects when that is
 * not confirmed.
 */
async function revokeWithRenewal(
  session: AuthSession,
  revoke: (session: AuthSession) => Promise<void>,
  refresh: SessionRecovery['refresh'],
): Promise<void> {
  try {
    await revoke(session)
    return
  } catch (error) {
    if (!isUnauthorized(error) || !session.refreshToken) throw error
  }

  let renewed: AuthSession
  try {
    renewed = { ...session, ...await refresh(session.refreshToken, AbortSignal.timeout(10_000)) }
    // Keep the stored pair current for other tabs, unless this sign-in was ended or replaced.
    const stored = readStoredSession()
    if (stored && isSameSignIn(stored, session) && stored.refreshToken === session.refreshToken) {
      writeStoredSession(renewed)
    }
  } catch (error) {
    if (!isUnauthorized(error)) throw error
    // The server rejects this token: the sign-in has ended, unless an uncoordinated tab used it.
    const latest = await readReplacement(session.refreshToken)
    if (!latest || !isSameSignIn(latest, session) || latest.refreshToken === session.refreshToken) return
    renewed = latest
  }
  await revoke(renewed)
}

/**
 * Ends the stored sign-in on the server. Holds the refresh lock so no tab rotates meanwhile,
 * and only ever sends the tokens of the sign-in that was stored when logout began.
 */
export async function revokeStoredSignIn(
  revoke: (session: AuthSession) => Promise<void>,
  refresh: SessionRecovery['refresh'],
): Promise<void> {
  const session = readStoredSession()
  const pending = refreshInFlight
  invalidateSessionRequests()
  logoutVersion = getSessionVersion()
  if (!session) return

  // Wait for a rotation running in this or another tab, then read the pair it stored.
  await pending?.promise.catch(() => undefined)
  await withRefreshLock(async (waited) => {
    const latest = waited ? await readReplacement(session.refreshToken) : readStoredSession()
    await revokeWithRenewal(
      latest && isSameSignIn(latest, session) ? latest : session, revoke, refresh,
    )
  })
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

function isFormDataBody(body: unknown): body is FormData {
  return typeof FormData !== 'undefined' && body instanceof FormData
}

function buildHeaders(options: RequestOptions, accept: string, token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    ...options.headers,
  }

  if (token) headers.Authorization = `Bearer ${token}`

  if (options.body !== undefined && !isFormDataBody(options.body)) {
    headers['Content-Type'] = 'application/json'
  }

  return headers
}

function getManagedSession(options: RequestOptions): AuthSession | null {
  if (options.auth === false || new Headers(options.headers).has('Authorization')) return null
  return readStoredSession()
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
    memberId: Number.isSafeInteger(payload.memberId) && payload.memberId! > 0 ? payload.memberId : undefined,
  })
}

/** Runs under the refresh lock. Resolves to the access token to retry with, if any. */
async function rotateTokens(
  recovery: SessionRecovery,
  original: AuthSession,
  version: number,
  waited: boolean,
): Promise<string | undefined> {
  const current = waited ? await readReplacement(original.refreshToken) : readStoredSession()
  if (!current || version !== getSessionVersion() || !isSameSignIn(current, original)) return
  // Another tab rotated while this one waited for the lock.
  if (current.accessToken !== original.accessToken) return current.accessToken
  if (!current.refreshToken) {
    recovery.expire()
    return
  }

  try {
    const tokens = await recovery.refresh(current.refreshToken, AbortSignal.timeout(10_000))
    const latest = readStoredSession()
    // A response for a sign-in that has ended or been replaced is dropped.
    if (sessionRecovery !== recovery || !latest || !isSameSignIn(latest, current)) return
    if (latest.refreshToken !== current.refreshToken) return latest.accessToken
    if (!tokens.accessToken || !tokens.refreshToken || !Number.isFinite(Date.parse(tokens.expiresAt))) {
      if (version === getSessionVersion()) recovery.expire()
      return
    }
    // Stored even if logout has started here, so that logout revokes with this pair.
    recovery.rotate({ ...latest, ...tokens })
    return tokens.accessToken
  } catch (error) {
    if (!(error instanceof ApiError) || ![400, 401, 403, 423].includes(error.status)) return
    // The token may have been used by a tab this one could not coordinate with.
    const latest = await readReplacement(current.refreshToken)
    if (sessionRecovery !== recovery || version !== getSessionVersion()) return
    if (!latest || !isSameSignIn(latest, current)) return
    if (latest.refreshToken !== current.refreshToken) return latest.accessToken
    recovery.expire()
  }
}

async function recoverSession(original: AuthSession, version: number): Promise<string | undefined> {
  const recovery = sessionRecovery
  const current = readStoredSession()
  if (!recovery || !current || version !== getSessionVersion() || version === logoutVersion) return
  if (!isSameSignIn(current, original)) return

  // A request may receive its 401 after another request or tab already rotated the session.
  if (current.accessToken !== original.accessToken) return current.accessToken

  const pending = refreshInFlight?.version === version
    ? refreshInFlight
    : { version, promise: withRefreshLock((waited) => rotateTokens(recovery, original, version, waited)) }
  refreshInFlight = pending

  try {
    return await pending.promise
  } catch {
    return
  } finally {
    if (refreshInFlight === pending) refreshInFlight = undefined
  }
}

async function sendRequest(
  path: string,
  options: RequestOptions,
  accept: string,
  connectionError: string,
): Promise<Response> {
  const original = getManagedSession(options)
  const version = getSessionVersion()
  const method = options.method ?? 'GET'
  const url = buildRequestUrl(path, options.query)

  async function send(token?: string) {
    try {
      return await fetch(url, {
        method,
        headers: buildHeaders(options, accept, token),
        body:
          options.body === undefined
            ? undefined
            : isFormDataBody(options.body)
              ? options.body
              : JSON.stringify(options.body),
        credentials: 'include',
        signal: options.signal,
      })
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: connectionError })
    }
  }

  async function check(response: Response) {
    try {
      await throwIfErrorResponse(response)
    } catch (error) {
      if (original && version === getSessionVersion() && version !== logoutVersion &&
          error instanceof ApiError && error.status === 403 && error.code === 'PASSWORD_CHANGE_REQUIRED') {
        sessionRecovery?.requirePasswordChange()
      }
      throw error
    }
  }

  const response = await send(original?.accessToken)
  try {
    await check(response)
    return response
  } catch (error) {
    if (!original || env.useMockAuth || options.signal?.aborted ||
        !(error instanceof ApiError) || error.status !== 401 ||
        (error.code !== 'UNAUTHORIZED' &&
          !(error.code === 'HTTP_401' && /^Bearer\b/i.test(response.headers.get('www-authenticate') ?? '')))) {
      throw error
    }

    const token = await recoverSession(original, version)
    options.signal?.throwIfAborted()
    if (!token || version !== getSessionVersion()) throw error
    if (method !== 'GET') {
      throw new ApiError({ status: 401, code: 'SESSION_REFRESHED',
        message: 'Phiên đăng nhập đã được làm mới. Vui lòng thực hiện lại thao tác.' })
    }
    const retried = await send(token)
    await check(retried)
    return retried
  }
}

export async function httpRequest<TResponse>(
  path: string,
  options: RequestOptions = {},
): Promise<TResponse> {
  const response = await sendRequest(path, options, 'application/json',
    'Không thể kết nối máy chủ. Kiểm tra kết nối mạng và thử gửi lại.')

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
  const response = await sendRequest(path, options, 'application/pdf, application/octet-stream, */*',
    'Không thể kết nối máy chủ để tải tệp. Vui lòng thử lại.')

  const blob = await response.blob()
  const filename = extractFilenameFromHeader(response.headers.get('content-disposition'))
  return { blob, filename }
}
