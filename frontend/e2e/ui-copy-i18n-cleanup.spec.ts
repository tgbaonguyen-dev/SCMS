import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from './helpers/auth.ts'

const FORBIDDEN_SRS_PATTERN = /\b(FR-\d|BR-\d|NFR-\d|UC\d{2}|SCMS-\d)\b/
const FORBIDDEN_SCREEN_PATTERN = /\((G\d{2}|C\d{2}|R\d{2}|M\d{2}|P\d{2}|X\d{2})\)/

test.describe('UI Copy, i18n & Formatting Cleanup', () => {
  test('Manager portal hides SRS/screen codes and internal setting keys', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    for (const path of ['/manager', '/manager/settings', '/manager/reviews', '/manager/reports']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
      expect(bodyText).not.toContain('scms_opening_hours_v1')
      expect(bodyText).not.toContain('auth.otp_expiry_minutes')
    }
    expect(pageErrors).toEqual([])
  })

  test('Coach portal hides screen codes and internal technical strings', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)

    for (const path of ['/coach/sessions', '/coach/plans', '/coach/member-profile']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
      expect(bodyText).not.toContain('training_plan_versions')
      expect(bodyText).not.toContain('(CLASS)')
      expect(bodyText).not.toContain('(MEMBER)')
      expect(bodyText).not.toMatch(/\b(MALE|FEMALE)\b/)
    }
    expect(pageErrors).toEqual([])
  })

  test('Reception portal hides screen codes and POST /api/refunds', async ({ page, request }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)

    for (const path of [
      '/reception/orders',
      '/reception/needs-action',
      '/reception/cash-summary',
      '/reception/support',
    ]) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
      expect(bodyText).not.toContain('POST /api/refunds')
      expect(bodyText).not.toContain('POST /API/REFUNDS')
    }
    expect(pageErrors).toEqual([])
  })

  test('Member portal & Notifications hide SRS and screen codes', async ({ page, request }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    for (const path of ['/member', '/member/schedule', '/member/health', '/notifications']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
    }
    expect(pageErrors).toEqual([])
  })
})
