import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

test.describe('G16 Audit Logs & G17 System Settings API prep (SCMS-74)', () => {
  test('G16 renders JSON-string oldValues/newValues and reason from GET /api/audit-logs', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    await page.route('**/api/audit-logs**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 4001,
              occurredAt: '2026-12-08T02:00:00Z',
              actorId: 1,
              actorName: 'Quản lý Trung tâm',
              actorRole: 'MANAGER',
              actionGroup: 'SETTINGS',
              action: 'SYSTEM_SETTING_UPDATED',
              entityType: 'SystemSetting',
              entityId: 'auth.otp_expiry_minutes',
              summary: 'Cập nhật thời hạn mã OTP từ 5 phút lên 10 phút',
              reason: 'Tăng trải nghiệm nhận email giờ cao điểm',
              oldValues: JSON.stringify({ otpExpiryMinutes: 5 }),
              newValues: JSON.stringify(['schedule.view_all']),
            },
          ],
          page: 1,
          pageSize: 50,
          totalCount: 1,
        }),
      })
    })

    await page.goto('/manager/audit-logs')
    await expect(
      page.getByText('Cập nhật thời hạn mã OTP từ 5 phút lên 10 phút'),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Xem chi tiết' }).click()
    await expect(page.getByText('Tăng trải nghiệm nhận email giờ cao điểm')).toBeVisible()
    await expect(page.getByText('otpExpiryMinutes')).toBeVisible()
    await expect(page.getByRole('dialog').getByText(/\[\s*"schedule\.view_all"\s*\]/)).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('G17 forwards rowVersion and handles 409 Conflict on cancelling stale edits', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    let getCount = 0
    let receivedRowVersion: string | number | null | undefined

    await page.route('**/api/system-settings**', async (route) => {
      const req = route.request()
      if (req.method() === 'GET') {
        getCount += 1
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([
            {
              key: 'auth.otp_expiry_minutes',
              groupName: 'Tài khoản',
              value: getCount === 1 ? '5' : '8',
              defaultValue: '5',
              valueType: 'int',
              unit: 'phút',
              description: 'Thời hạn mã OTP',
              min: 1,
              max: 30,
              rowVersion: getCount === 1 ? '101' : '102',
            },
          ]),
        })
        return
      }
      if (req.method() === 'PUT') {
        const body = req.postDataJSON() as {
          items: Array<{ key: string; value: string; rowVersion?: string | number | null }>
        }
        receivedRowVersion = body.items[0]?.rowVersion
        await route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 'CONCURRENCY_CONFLICT',
            message: 'Cấu hình đã bị thay đổi bởi quản lý khác. Vui lòng tải lại.',
          }),
        })
        return
      }
      await route.continue()
    })

    await page.goto('/manager/settings')
    await expect(page.getByText('Thời hạn mã OTP')).toBeVisible()

    await page.getByRole('button', { name: 'Sửa nhóm' }).first().click()
    await page.locator('input[type="number"]').first().fill('10')
    await page.getByRole('button', { name: 'Lưu', exact: true }).click()
    await page.getByRole('button', { name: 'Xác nhận lưu' }).click()

    expect(receivedRowVersion).toBe('101')
    await expect(page.getByText('Xung đột cập nhật đồng thời')).toBeVisible()
    await expect(
      page.getByText('Cấu hình đã bị thay đổi bởi quản lý khác. Vui lòng tải lại.'),
    ).toBeVisible()

    await expect(page.getByRole('button', { name: 'Tải lại cấu hình' })).toHaveCount(0)
    await page.getByRole('button', { name: 'Hủy', exact: true }).click()
    await expect(page.getByText('Xung đột cập nhật đồng thời')).toBeHidden()
    await expect(page.getByText('8 phút')).toBeVisible()
    expect(pageErrors).toEqual([])
  })
})
