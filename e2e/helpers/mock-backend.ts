import type { Page, Request, Route } from '@playwright/test'

/**
 * A backend-independent mock for read-only specs. Nothing here reaches a real server: one catch-all route answers every
 * /api/ request (404 for reads) and records every non-GET request, and the specs register more specific routes after it
 * (Playwright uses the route registered last first). Call installApiMock() before any other page.route().
 */

export type MockRole = 'Member' | 'Receptionist' | 'Manager'

export interface RecordedWrite {
  method: string
  path: string
  body: unknown
}

export interface ApiMock {
  /** Every non-GET request the page sent to /api/, in order (including ones a later route answered). */
  writes: RecordedWrite[]
  /** Writes whose path matches the pattern. */
  writesTo: (pattern: RegExp) => RecordedWrite[]
  /** GET and other requests per path, for "no request was made" checks. */
  requested: string[]
}

const API_PATH = /^\/api\//

/** POST endpoints that only compute and never save (the membership preview): recorded as requests, not as writes. */
const READ_ONLY_POSTS: readonly RegExp[] = [/^\/api\/memberships\/preview$/]

function parseBody(request: Request): unknown {
  const raw = request.postData()
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

export async function installApiMock(page: Page): Promise<ApiMock> {
  const writes: RecordedWrite[] = []
  const requested: string[] = []

  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!API_PATH.test(url.pathname)) return
    requested.push(`${request.method()} ${url.pathname}`)
    if (request.method() !== 'GET' && request.method() !== 'OPTIONS' && !READ_ONLY_POSTS.some((pattern) => pattern.test(url.pathname))) {
      writes.push({ method: request.method(), path: url.pathname, body: parseBody(request) })
    }
  })

  // A URL predicate, not '**/api/**': Vite serves modules such as /src/features/x/api/y.ts, which must not be intercepted.
  await page.route((url) => url.pathname.startsWith('/api/'), (route: Route) => {
    const request = route.request()
    if (request.method() === 'GET') {
      return route.fulfill({ status: 404, json: { message: 'Not mocked in this spec.' } })
    }
    return route.fulfill({ status: 500, json: { message: 'Unexpected write in a mocked spec.' } })
  })

  return {
    writes,
    requested,
    writesTo: (pattern) => writes.filter((write) => pattern.test(write.path)),
  }
}

export interface MockUser {
  id?: number
  role: MockRole
  email?: string
  fullName?: string
  permissions?: string[]
}

/** Signs a user in without a login request: stores the session the app reads at start-up, and answers /api/auth/me. */
export async function seedSession(page: Page, user: MockUser): Promise<void> {
  const id = user.id ?? (user.role === 'Member' ? 501 : user.role === 'Manager' ? 1 : 301)
  const email = user.email ?? `${user.role.toLowerCase()}.mock@kinetra.local`
  const fullName = user.fullName ?? `${user.role} Mock`
  const permissions = user.permissions ?? []
  const session = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    expiresAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
    mustChangePassword: false,
    signInId: `mock-sign-in-${user.role}`,
    user: { id: String(id), email, fullName, role: user.role, permissions },
  }
  await page.addInitScript((value) => {
    window.localStorage.setItem('scms.auth.session', JSON.stringify(value))
  }, session)
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: { id, email, fullName, roleCode: user.role, permissions },
  }))
}

/** Answers GET /api/system-settings with the given policy.member_cancel_refund_hours value (or a failure when undefined). */
export async function mockRefundCutoff(page: Page, hours: number | undefined): Promise<void> {
  await page.route('**/api/system-settings', (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    if (hours === undefined) return route.fulfill({ status: 500, json: { message: 'Không đọc được cấu hình.' } })
    return route.fulfill({
      json: [{ key: 'policy.member_cancel_refund_hours', value: String(hours), type: 'int', description: 'Refund cutoff' }],
    })
  })
}
