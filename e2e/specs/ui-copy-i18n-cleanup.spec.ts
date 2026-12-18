import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

const FORBIDDEN_SRS_PATTERN = /\b(FR-\d|BR-\d|NFR-\d|UC\d{2}|SCMS-\d)\b/
const FORBIDDEN_SCREEN_PATTERN = /\b[GCRMPXAD]\d{2}\b/

test.describe('UI Copy, i18n & Formatting Cleanup', () => {
  test('Public Landing page hides SRS and screen codes', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    await page.goto('/')
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10000 })
    const bodyText = await page.locator('body').innerText()
    expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
    expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
    expect(pageErrors).toEqual([])
  })

  test('Manager portal hides SRS/screen codes, audit internal tokens, and setting keys', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    for (const path of [
      '/manager',
      '/manager/settings',
      '/manager/reviews',
      '/manager/reports',
      '/manager/audit-logs',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10000 })
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
      expect(bodyText).not.toContain('scms_opening_hours_v1')
      expect(bodyText).not.toContain('auth.otp_expiry_minutes')
      expect(bodyText).not.toContain('SYSTEM_SETTING_UPDATED')
      expect(bodyText).not.toContain('old_values')
      expect(bodyText).not.toContain('append-only')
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

    for (const path of [
      '/coach/sessions',
      '/coach/sessions?classId=11&sessionId=98',
      '/coach/plans',
      '/coach/member-profile',
      '/coach/ai-recommendations',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10000 })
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

  test('Reception portal hides screen codes, raw enums, and POST /api/refunds', async ({
    page,
    request,
  }) => {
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
      await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10000 })
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
      expect(bodyText).not.toContain('POST /api/refunds')
      expect(bodyText).not.toContain('(VOID)')
      expect(bodyText).not.toContain('(DUPLICATE)')
      expect(bodyText).not.toContain('(PENDING_REFUND)')
      expect(bodyText).not.toContain('(NEEDS_ACTION)')
    }
    expect(pageErrors).toEqual([])
  })

  test('Member portal, Receipts & Notifications hide SRS and screen codes', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    for (const path of [
      '/member',
      '/member/schedule',
      '/member/receipts',
      '/member/health',
      '/notifications',
    ]) {
      await page.goto(path)
      await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10000 })
      const bodyText = await page.locator('body').innerText()
      expect(bodyText).not.toMatch(FORBIDDEN_SRS_PATTERN)
      expect(bodyText).not.toMatch(FORBIDDEN_SCREEN_PATTERN)
    }
    expect(pageErrors).toEqual([])
  })
})
