import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from './helpers/auth.ts'

test.describe('SCMS-73: Dynamic RBAC UI, Manager Read-Only (FR-4.11) & Member X02 403', () => {
  test('Disabling a Coach permission in /api/auth/me hides menu item, blocks route with 403, and hides action button', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)

    // Remove ai.recommend and message.send from live /api/auth/me response
    await page.route('**/api/auth/me', async (route) => {
      const response = await route.fetch()
      const json = (await response.json()) as { permissions?: string[] }
      const filtered = (json.permissions ?? []).filter(
        (code) => code !== 'ai.recommend' && code !== 'message.send',
      )
      await route.fulfill({
        response,
        body: JSON.stringify({ ...json, permissions: filtered }),
      })
    })

    await page.goto('/coach/sessions')
    await expect(page.getByRole('heading', { name: /Điều hành buổi học/i })).toBeVisible({
      timeout: 10000,
    })

    // Sidebar hides Gợi ý bài tập AI when ai.recommend is disabled
    await expect(page.getByRole('button', { name: 'Gợi ý bài tập AI' })).toHaveCount(0)
    // C03 hides send message button when message.send is disabled
    await expect(page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/i })).toHaveCount(0)

    // Direct navigation to /coach/ai-recommendations returns X02 403
    await page.goto('/coach/ai-recommendations')
    await expect(page.getByText('MÃ LỖI 403')).toBeVisible({ timeout: 10000 })

    expect(pageErrors).toEqual([])
  })

  test('Disabling a Receptionist permission in /api/auth/me hides menu item and blocks route with 403', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)

    await page.route('**/api/auth/me', async (route) => {
      const response = await route.fetch()
      const json = (await response.json()) as { permissions?: string[] }
      const filtered = (json.permissions ?? []).filter(
        (code) => code !== 'report.cash_own' && code !== 'receipt.void',
      )
      await route.fulfill({
        response,
        body: JSON.stringify({ ...json, permissions: filtered }),
      })
    })

    await page.goto('/reception/orders')
    await expect(page.getByRole('heading', { name: /Đơn hàng & Biên nhận/i })).toBeVisible({
      timeout: 10000,
    })
    // Sidebar hides Chốt quỹ ngày when report.cash_own is disabled
    await expect(page.getByRole('button', { name: 'Chốt quỹ ngày' })).toHaveCount(0)

    // Direct navigation to /reception/cash-summary returns X02 403
    await page.goto('/reception/cash-summary')
    await expect(page.getByText('MÃ LỖI 403')).toBeVisible({ timeout: 10000 })

    expect(pageErrors).toEqual([])
  })

  test('Manager sees clean read-only UI on C04, C06, C07 without 403 (FR-4.11)', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    // C04 read-only
    await page.goto('/coach/plans')
    await expect(page.getByRole('heading', { name: /KẾ HOẠCH TẬP LUYỆN/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText('MÃ LỖI 403')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /\+ TẠO KẾ HOẠCH MỚI/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /CHỈNH SỬA/i })).toHaveCount(0)

    // C06 read-only
    await page.goto('/coach/member-profile')
    await expect(page.getByRole('heading', { name: /Hồ sơ học viên/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText('MÃ LỖI 403')).toHaveCount(0)
    await expect(page.getByTestId('c06-readonly-notes')).toBeVisible()
    await expect(page.getByRole('button', { name: /Gửi tin \/ BTVN riêng/i })).toHaveCount(0)

    // C03 / C07: Manager has no send-message CTA
    await page.goto('/coach/sessions')
    await expect(page.getByRole('heading', { name: /Điểm danh & Kết quả buổi học/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByText('MÃ LỖI 403')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/i })).toHaveCount(0)

    expect(pageErrors).toEqual([])
  })

  test('Member portal routes 403 FORBIDDEN responses to X02 PageErrorBoundary', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    await page.route('**/api/members/me/profile', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 403,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'FORBIDDEN',
          message: 'Bạn không có quyền truy cập tài nguyên này.',
        }),
      })
    })

    await page.goto('/member/profile')
    await expect(page.getByText('MÃ LỖI 403')).toBeVisible({ timeout: 10000 })
  })
})
