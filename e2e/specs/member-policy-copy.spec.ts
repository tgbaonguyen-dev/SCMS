import { expect, test, type Page } from '@playwright/test'
import { installApiMock, seedSession } from '../helpers/mock-backend.ts'

// Mocked and backend-independent: every /api/ call is answered here, and the writes are counted, never sent.

const CANCEL = /\/api\/orders\/99801\/cancel$/

async function openQrPage(page: Page, minutesLeft: number, orderType = 'MEMBERSHIP') {
  const api = await installApiMock(page)
  await seedSession(page, { role: 'Member' })
  const expiresAt = new Date(Date.now() + minutesLeft * 60_000).toISOString()
  await page.route('**/api/orders/99801', (route) => route.fulfill({ json: {
    id: 99801, orderCode: 'DH00099801', orderType, amount: 20000,
    status: 'PENDING', qrContent: 'qr-test', createdAt: new Date().toISOString(), expiresAt,
  } }))
  await page.route('**/api/orders/99801/cancel', (route) => route.fulfill({ status: 204 }))
  await page.goto('/member/payments/qr?orderId=99801')
  await expect(page.getByTestId('qr-expiry-note')).toBeVisible()
  return { api, expiresAt }
}

test.describe('member payment screens', () => {
  test('the QR page uses the order expiry, not a fixed 15 minutes, and explains late or wrong transfers', async ({ page }) => {
    const { expiresAt } = await openQrPage(page, 42)
    const note = page.getByTestId('qr-expiry-note')
    await expect(note).toContainText('hiệu lực đến')
    // The time shown is the order's own expiry (Vietnam time, HH:mm), 42 minutes from now rather than a fixed 15.
    const expiryClock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(new Date(expiresAt))
    await expect(note).toContainText(expiryClock)
    await expect(page.getByTestId('qr-late-transfer-note')).toContainText('chuyển khoản')
    await expect(page.getByText(/mặc định 180 ngày/)).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/15 phút/)
  })

  test('cancelling an unpaid order: keeping the order sends nothing, confirming sends exactly one request', async ({ page }) => {
    const { api } = await openQrPage(page, 10)
    const cancel = page.getByRole('button', { name: 'HỦY ĐƠN CHƯA THANH TOÁN' })

    await cancel.click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Hủy đơn chưa thanh toán?')
    await expect(dialog).toContainText(/đã chuyển khoản/i)
    await dialog.getByRole('button', { name: 'GIỮ ĐƠN' }).click()
    await expect(dialog).toHaveCount(0)
    expect(api.writesTo(CANCEL)).toHaveLength(0)

    await cancel.click()
    await page.getByRole('dialog').getByRole('button', { name: 'HỦY ĐƠN', exact: true }).click()
    await expect.poll(() => api.writesTo(CANCEL).length).toBe(1)
    expect(api.writes).toHaveLength(1)
  })

  test('closing the cancel dialog with Escape sends nothing', async ({ page }) => {
    const { api } = await openQrPage(page, 10)
    await page.getByRole('button', { name: 'HỦY ĐƠN CHƯA THANH TOÁN' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(api.writes).toHaveLength(0)
  })

  test('a pending class QR does not offer the paid-enrollment cancellation path', async ({ page }) => {
    const { api } = await openQrPage(page, 10, 'CLASS')
    await expect(page.getByTestId('qr-class-cancel-unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: 'HỦY ĐƠN CHƯA THANH TOÁN' })).toHaveCount(0)
    expect(api.writes).toHaveLength(0)
  })

  for (const cap of [90, 180]) {
    test(`membership checkout reports the configured cap of ${cap} days from the preview`, async ({ page }) => {
      await installApiMock(page)
      await seedSession(page, { role: 'Member' })
      await page.route('**/api/public/membership-plans', (route) => route.fulfill({
        json: [{ id: 2, name: 'Gói 30 ngày', durationDays: 30, price: 500000, description: 'Gói thử', isActive: true }],
      }))
      await page.route('**/api/memberships/me', (route) => route.fulfill({ json: { history: [] } }))
      await page.route('**/api/memberships/preview', (route) => route.fulfill({
        json: { startDate: '2027-01-10', endDate: '2027-02-08', price: 500000, totalRemainingDays: 30, exceeds180DayCap: false, maxRemainingDays: cap },
      }))
      await page.goto('/member/memberships/checkout')
      const note = page.getByTestId('membership-cap-note')
      await expect(note).toContainText(`tối đa ${cap} ngày`)
      await expect(note).toContainText('không bị giới hạn')
      await expect(page.locator('body')).not.toContainText(/15 phút/)
    })
  }

  test('the health page carries the medical disclaimer and the privacy scope', async ({ page }) => {
    await installApiMock(page)
    await seedSession(page, { role: 'Member' })
    await page.goto('/member/health')
    const aside = page.getByTestId('health-disclaimer')
    await expect(aside).toContainText('không phải chẩn đoán hay tư vấn y tế')
    await expect(aside).toContainText('Khai báo sức khỏe PAR-Q+ và sinh hiệu không gửi cho AI.')
    await expect(aside).toContainText('Nếu bạn đồng ý, một số chỉ số cơ thể gần nhất được dùng dưới dạng ẩn danh')
    await aside.getByRole('button', { name: 'Xem quy định và chính sách' }).click()
    await expect(page.getByTestId('center-policy-dialog')).toBeVisible()
  })
})
