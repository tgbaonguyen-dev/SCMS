import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const E2E_API_BASE_URL = process.env.E2E_API_BASE_URL ?? 'http://localhost:5012'
export const E2E_DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD ?? 'Kinetra@2026'

export const SEEDED_ACCOUNTS = {
  manager: {
    email: 'manager@kinetra.local',
    password: E2E_DEMO_PASSWORD,
    homePath: '/manager',
  },
  coach: {
    email: 'coach.minh@kinetra.local',
    password: E2E_DEMO_PASSWORD,
    homePath: '/coach',
  },
  receptionist: {
    email: 'reception.lan@kinetra.local',
    password: E2E_DEMO_PASSWORD,
    homePath: '/reception',
  },
  member: {
    email: 'member.an@kinetra.local',
    password: E2E_DEMO_PASSWORD,
    homePath: '/member',
  },
} as const

export async function isBackendReady(request: APIRequestContext): Promise<boolean> {
  try {
    const response = await request.get(`${E2E_API_BASE_URL}/health/ready`, {
      timeout: 3_000,
    })
    return response.ok()
  } catch {
    return false
  }
}

export function trackPageErrors(page: Page): string[] {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })
  return pageErrors
}

export async function loginViaUi(
  page: Page,
  credentials: { email: string; password: string; homePath: string },
): Promise<void> {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'ĐĂNG NHẬP TÀI KHOẢN' })).toBeVisible()

  await page.locator('input[type="email"]').fill(credentials.email)
  await page.locator('input[type="password"]').fill(credentials.password)
  await page.getByRole('button', { name: 'ĐĂNG NHẬP', exact: true }).click()

  await expect(page).toHaveURL(new RegExp(`${credentials.homePath}(/|$)`))
}

/** Seconds of validity left in a JWT access token (0 when it cannot be read). */
function secondsLeft(token: string): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as { exp?: number }
    return (payload.exp ?? 0) - Math.floor(Date.now() / 1000)
  } catch {
    return 0
  }
}

// Cached per API + account + password, so a Coach, a second Coach and the Manager never share a token.
const apiTokenCache = new Map<string, Promise<string>>()

/**
 * API access token for a seeded account, logged in once per worker process and renewed when fewer
 * than 60 seconds of validity remain. The backend allows only 30 login attempts per minute per IP,
 * so specs must not log in again for every test.
 */
export function getApiToken(
  request: APIRequestContext,
  email: string,
  password: string = E2E_DEMO_PASSWORD,
): Promise<string> {
  const key = `${E2E_API_BASE_URL}|${email}|${password}`
  const cached = apiTokenCache.get(key)
  if (cached) {
    return cached.then(async (token) => {
      if (secondsLeft(token) > 60) return token
      apiTokenCache.delete(key)
      return getApiToken(request, email, password)
    })
  }
  const fresh = (async () => {
    const res = await request.post(`${E2E_API_BASE_URL}/api/auth/login`, {
      data: { email, password },
    })
    expect(res.ok(), `API login for ${email} failed with HTTP ${res.status()}`).toBeTruthy()
    return ((await res.json()) as { accessToken: string }).accessToken
  })()
  apiTokenCache.set(key, fresh)
  fresh.catch(() => apiTokenCache.delete(key))
  return fresh
}

const SESSION_STORAGE_KEY = 'scms.auth.session'
const SESSION_MAX_AGE_MS = 8 * 60 * 1000
const storedSessionCache = new Map<string, { at: number; raw: Promise<string> }>()

/**
 * Sign in once per account through the real login screen, then reuse the stored session for later
 * tests by seeding localStorage before the app loads (kept under the 30-logins-per-minute limit).
 * The cache is keyed by account, so each role keeps its own session; entries older than 8 minutes
 * are discarded and a fresh UI login is performed. Specs that test the login flow itself must use
 * loginViaUi.
 */
export async function loginCached(
  page: Page,
  credentials: { email: string; password: string; homePath: string },
): Promise<void> {
  const key = `${E2E_API_BASE_URL}|${credentials.email}|${credentials.password}`
  let entry = storedSessionCache.get(key)
  if (!entry || Date.now() - entry.at > SESSION_MAX_AGE_MS) {
    const raw = (async () => {
      const context = await page.context().browser()!.newContext()
      try {
        const loginPage = await context.newPage()
        await loginViaUi(loginPage, credentials)
        const stored = await loginPage.evaluate(
          (k) => window.localStorage.getItem(k),
          SESSION_STORAGE_KEY,
        )
        expect(stored, 'login must store a session').toBeTruthy()
        return stored as string
      } finally {
        await context.close()
      }
    })()
    entry = { at: Date.now(), raw }
    storedSessionCache.set(key, entry)
    raw.catch(() => storedSessionCache.delete(key))
  }
  const raw = await entry.raw
  await page.addInitScript(
    ([k, v]) => window.localStorage.setItem(k, v),
    [SESSION_STORAGE_KEY, raw] as const,
  )
  await page.goto(credentials.homePath)
  await expect(page).toHaveURL(new RegExp(`${credentials.homePath}(/|$)`))
}
