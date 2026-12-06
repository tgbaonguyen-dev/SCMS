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
