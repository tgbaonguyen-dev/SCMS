import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

test.describe('Public & error routes smoke', () => {
  test('renders landing, catalog, plans, coaches, login, and 404 without page errors', async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page)

    await page.goto('/')
    await expect(page).toHaveTitle(/Kinetra/i)

    await page.goto('/classes')
    await expect(page).toHaveURL(/\/classes/)

    await page.goto('/plans')
    await expect(page).toHaveURL(/\/plans/)

    await page.goto('/coaches')
    await expect(page).toHaveURL(/\/coaches/)

    await page.goto('/login')
    await expect(page.getByRole('heading', { name: /đăng nhập/i })).toBeVisible()

    await page.goto('/route-khong-ton-tai-e2e')
    await expect(page.getByText('404', { exact: true })).toBeVisible()

    expect(pageErrors).toEqual([])
  })
})

test.describe('Full-stack 4-role login smoke (requires live backend on :5012)', () => {
  test('logs in across all 4 seeded roles and loads key portals', async ({ browser, request }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    const checks = [
      { account: SEEDED_ACCOUNTS.manager, extraPaths: ['/manager/sports', '/manager/courses', '/manager/staff'] },
      { account: SEEDED_ACCOUNTS.coach, extraPaths: ['/coach/sessions'] },
      { account: SEEDED_ACCOUNTS.receptionist, extraPaths: ['/reception/support'] },
      { account: SEEDED_ACCOUNTS.member, extraPaths: ['/member/profile'] },
    ] as const

    for (const { account, extraPaths } of checks) {
      const context = await browser.newContext({
        locale: 'vi-VN',
        timezoneId: 'Asia/Ho_Chi_Minh',
      })
      const page = await context.newPage()
      const pageErrors = trackPageErrors(page)

      await loginViaUi(page, account)
      for (const path of extraPaths) {
        await page.goto(path)
        await expect(page).toHaveURL(new RegExp(`${path}(/|$)`))
      }

      expect(pageErrors).toEqual([])
      await context.close()
    }
  })
})
