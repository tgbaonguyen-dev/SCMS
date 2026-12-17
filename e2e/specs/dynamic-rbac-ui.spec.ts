import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

test.describe('SCMS-73: Dynamic RBAC UI, Manager Read-Only (FR-4.11) & Member X02 403', () => {
  test('Disabling Coach permissions hides menu/buttons, blocks single-permission route, and keeps multi-permission C06 accessible', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)

    // Remove ai.recommend, message.send, and progress.note while keeping health.view
    await page.route('**/api/auth/me', async (route) => {
      const response = await route.fetch()
      const json = (await response.json()) as { permissions?: string[] }
      const filtered = (json.permissions ?? []).filter(
        (code) => code !== 'ai.recommend' && code !== 'message.send' && code !== 'progress.note',
      )
      await route.fulfill({
        response,
        body: JSON.stringify({ ...json, permissions: filtered }),
      })
    })

    const classesLoaded = page.waitForResponse(
      (res) => res.url().includes('/api/classes') && res.request().method() === 'GET',
    )
    await page.goto('/coach/sessions')
    await expect(page.getByRole('heading', { name: /Điểm Danh & Kết Quả/i })).toBeVisible({
      timeout: 10000,
    })
    await classesLoaded
    // Wait until a class option is populated in the selector so selectedClass is truthy
    await expect(page.getByRole('combobox', { name: 'Lớp học' })).toBeVisible({ timeout: 10000 })

    // Sidebar merges Điểm Danh & Kết Quả into Lịch Dạy and hides Gợi ý bài tập AI when ai.recommend is disabled
    await expect(page.getByRole('button', { name: 'Điểm Danh & Kết Quả' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Gợi ý bài tập AI' })).toHaveCount(0)
    // C03 header button MUST stay hidden even after classes finish loading
    await expect(page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/i })).toHaveCount(0)

    // Multi-permission C06 stays accessible when progress.note is off but health.view is on. Each section follows the
    // permission of its own request: no progress notes (that API needs progress.note), but the profile and the body
    // measurements (health.view) stay.
    const noteRequests: string[] = []
    page.on('request', (req) => {
      if (/\/api\/classes\/\d+\/progress-notes/.test(req.url())) noteRequests.push(req.url())
    })
    await page.goto('/coach/member-profile')
    await expect(page.getByRole('heading', { name: /Hồ sơ học viên/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByTestId('error-status-403')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Chỉ số cơ thể/ })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('button', { name: /^Nhận xét tiến độ/ })).toHaveCount(0)
    await chooseOption(selectTrigger(page, 'Lớp học'), 'Bơi Ếch Cơ Bản K01')
    await expect(page.getByTestId('c06-readonly-notes')).toHaveCount(0)
    expect(noteRequests).toEqual([])

    // Direct navigation to /coach/ai-recommendations returns X02 403
    await page.goto('/coach/ai-recommendations')
    await expect(page.getByTestId('error-status-403')).toBeVisible({ timeout: 10000 })

    expect(pageErrors).toEqual([])
  })

  test('Disabling Receptionist permissions hides menu/void button, blocks single-permission route, and keeps multi-permission R07 accessible', async ({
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

    // Return a sample invoice so the Receipts tab renders rows and we can assert the void button is hidden
    await page.route('**/api/invoices**', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue()
        return
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 501,
              receiptNo: 'BN-E2E-501',
              orderId: 901,
              payerName: 'Nguyễn Văn An',
              content: 'Gói Hội viên 3 tháng',
              amount: 1500000,
              method: 'CASH',
              kind: 'ORIGINAL',
              issuedAt: '2026-12-08T02:00:00Z',
            },
          ],
          page: 1,
          pageSize: 50,
          totalCount: 1,
        }),
      })
    })

    await page.goto('/reception/orders')
    await expect(page.getByRole('heading', { name: /Đơn hàng & Biên nhận/i })).toBeVisible({
      timeout: 10000,
    })
    // Sidebar hides Chốt quỹ ngày when report.cash_own is disabled
    await expect(page.getByRole('button', { name: 'Chốt quỹ ngày' })).toHaveCount(0)

    // Switch to Receipts tab and assert Void button & Status column are hidden for Receptionist
    await page.getByRole('tab', { name: /Biên nhận/i }).click()
    await expect(page.getByText('BN-E2E-501')).toBeVisible({ timeout: 10000 })
    await expect(page.getByRole('columnheader', { name: 'Trạng thái' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Hủy biên nhận/i })).toHaveCount(0)

    // Direct navigation to /reception/cash-summary returns X02 403
    await page.goto('/reception/cash-summary')
    await expect(page.getByTestId('error-status-403')).toBeVisible({ timeout: 10000 })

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
    await expect(page.getByRole('heading', { name: /Kế Hoạch Tập/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByTestId('error-status-403')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /\+ TẠO KẾ HOẠCH MỚI/i })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /CHỈNH SỬA/i })).toHaveCount(0)

    // C06 read-only (notes + D05 body measurements)
    await page.goto('/coach/member-profile')
    await expect(page.getByRole('heading', { name: /Hồ sơ học viên/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByTestId('error-status-403')).toHaveCount(0)
    await chooseOption(selectTrigger(page, 'Lớp học'), 'Bơi Ếch Cơ Bản K01')
    await expect(page.getByTestId('c06-readonly-notes')).toBeVisible()
    await expect(page.getByRole('button', { name: /Gửi tin \/ BTVN riêng/i })).toHaveCount(0)
    await page.getByRole('button', { name: /^Chỉ số cơ thể/i }).click()
    await expect(page.getByTestId('c06-readonly-measurements')).toBeVisible()
    await expect(page.getByRole('button', { name: /Lưu lần đo|Cập nhật lần đo|^Sửa$|^Xóa$/i })).toHaveCount(0)

    // C03 / C07: Manager has no send-message CTA
    await page.goto('/coach/sessions')
    await expect(page.getByRole('heading', { name: /Điểm Danh & Kết Quả/i })).toBeVisible({
      timeout: 10000,
    })
    await expect(page.getByTestId('error-status-403')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/i })).toHaveCount(0)

    expect(pageErrors).toEqual([])
  })

  test('Member portal routes 403 FORBIDDEN to X02 and recovers cleanly to /support without looping', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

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
    await expect(page.getByTestId('error-status-403')).toBeVisible({ timeout: 10000 })

    // Clicking the Support recovery CTA navigates cleanly to /support without looping back to 403
    await page.getByRole('button', { name: /Hỗ trợ|Liên hệ/i }).first().click()
    await expect(page).toHaveURL(/\/support/)
    await expect(page.getByTestId('error-status-403')).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })
})
