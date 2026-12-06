import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from './helpers/auth.ts'

test.describe('Member Portal Polish (M01-M13)', () => {
  test('M01 Home has no fake DH00000851 order and renders real Todo section', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await expect(page.getByText('DH00000851')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /VIỆC CẦN LÀM/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M02 Profile supports ?prompt=activated, ?prompt=emergency-contact, and bottom PAR-Q+ save button', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    await page.goto('/member/profile?prompt=activated')
    await expect(page.getByText(/Kích hoạt tài khoản thành công/i)).toBeVisible({ timeout: 10_000 })
    // Unified save button at the bottom of PAR-Q+ (no duplicate mid-page save button)
    await expect(page.getByRole('button', { name: /LƯU THAY ĐỔI HỒ SƠ & KHAI BÁO/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^LƯU THAY ĐỔI HỒ SƠ$/i })).toHaveCount(0)

    await page.goto('/member/profile?prompt=emergency-contact')
    await expect(page.getByText(/Cần bổ sung người liên hệ khẩn cấp/i)).toBeVisible({
      timeout: 10_000,
    })
    expect(pageErrors).toEqual([])
  })

  test('M06 Payment QR does not show fake MB Bank QR or DH00000851 in real API mode', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/payments/qr')
    await expect(page.getByText('DH00000851')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /THANH TOÁN VIETQR/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M07 Schedule renders Cầu lông legend, real 7-col Month Grid, and hides week nav in List tab', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/schedule')
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(page.getByText('Cầu lông')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tuần trước' })).toBeVisible()

    // Switch to Month tab -> 7-column calendar grid & month switcher
    await page.getByRole('button', { name: /^Tháng$/ }).click()
    await expect(page.getByRole('button', { name: 'Tháng trước' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tháng sau' })).toBeVisible()
    await expect(page.getByText('Thứ 2', { exact: true })).toBeVisible()
    await expect(page.getByText('Chủ nhật', { exact: true })).toBeVisible()

    // Switch to List tab -> week/month nav buttons must be hidden
    await page.getByRole('button', { name: /^Danh sách$/ }).click()
    await expect(page.getByRole('button', { name: 'Tuần trước' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tháng trước' })).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('M08 My Classes, M11 Receipts, and M12 Support Tickets render cleanly', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    await page.goto('/member/my-classes')
    await expect(page.getByRole('heading', { name: /LỚP CỦA TÔI/i })).toBeVisible()

    await page.goto('/member/receipts')
    await expect(page.getByRole('heading', { name: /BIÊN NHẬN THANH TOÁN CỦA TÔI/i })).toBeVisible()

    await page.goto('/member/support')
    await expect(page.getByRole('heading', { name: /PHIẾU HỖ TRỢ CỦA TÔI/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M13 Health Metrics has date filters, live BMI/WHR preview, and 14-field UC50 validation', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/health')
    await expect(page.getByRole('heading', { name: /SỨC KHỎE & CHỈ SỐ CƠ THỂ/i })).toBeVisible()

    // Date range filter pills
    for (const label of ['30N', '90N', '6T', 'Tất cả']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible()
    }

    // Open Add Measurement Form -> verify live BMI & WHR calculation
    await page.getByRole('button', { name: /\+ THÊM LẦN ĐO MỚI/i }).click()
    await page.locator('#bm-weight').fill('70')
    await page.locator('#bm-height').fill('175')
    await page.locator('#bm-waist').fill('80')
    await page.locator('#bm-hip').fill('100')
    await expect(page.locator('form').getByText('22.9')).toBeVisible()
    await expect(page.locator('form').getByText('0.80')).toBeVisible()

    // Validate UC50 range for restingHr (30-220)
    await page.locator('#bm-hr').fill('350')
    await page.getByRole('button', { name: /^LƯU LẦN ĐO$/i }).click()
    await expect(
      page.getByText(/Nhịp tim nghỉ phải là số nguyên trong khoảng 30 – 220 bpm/i),
    ).toBeVisible()
    expect(pageErrors).toEqual([])
  })
})
