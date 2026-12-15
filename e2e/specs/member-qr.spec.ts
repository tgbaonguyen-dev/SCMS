import { expect, test } from '@playwright/test'
import { loginViaUi, SEEDED_ACCOUNTS } from '../helpers/auth.ts'

test('a failed QR request keeps the order and lets the member retry', async ({ page }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.member)
  const order = {
    id: 3, orderCode: 'DH00000003', orderType: 'MEMBERSHIP', amount: 20000,
    status: 'PENDING', createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  }
  await page.route('**/api/orders/3', route => route.fulfill({ json: order }))
  let attempts = 0
  const quotaMessage = 'Bạn đã đạt giới hạn 3 mã VietQR trong 15 phút. Vui lòng thử lại sau 300 giây.'
  await page.route('**/api/orders/3/qr', route => {
    attempts += 1
    if (attempts === 1) return route.fulfill({ status: 503, json: { message: 'Chưa tạo được mã QR.' } })
    if (attempts === 2) return route.fulfill({ status: 429, json: { message: quotaMessage, retryAfterSeconds: 300 } })
    return route.fulfill({ json: { orderId: 3, qrContent: 'test-qr', amount: order.amount, expiresAt: order.expiresAt } })
  })
  await page.route('**/api/memberships/me', route => route.fulfill({
    json: { history: [{
      id: 7, planId: 2, planName: 'Gói thử', durationDays: 30,
      startDate: '2026-12-06', endDate: '2027-01-04', price: 20000, status: 'PENDING_PAYMENT',
    }] },
  }))
  await page.route('**/api/orders?**', route => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('orderType') !== 'MEMBERSHIP' || query.get('status') !== 'PENDING') return route.fallback()
    return route.fulfill({ json: { items: [order], totalCount: 1, page: 1, pageSize: 1 } })
  })
  await page.goto('/member/memberships')
  await page.getByRole('button', { name: 'Mở đơn thanh toán VietQR' }).click()
  await expect(page.getByText('Chưa tạo được mã VietQR', { exact: true })).toBeVisible()
  await expect(page.getByText(/#DH00000003/)).toBeVisible()
  await expect(page.getByText(/Bạn chưa có đơn thanh toán/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Thử tạo lại mã QR' }).click()
  await expect(page.getByText(quotaMessage, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Thử tạo lại mã QR' }).click()
  await expect(page.getByRole('img', { name: 'Mã VietQR cho đơn DH00000003' })).toBeVisible()
  await expect(page.getByText('Chưa tạo được mã VietQR', { exact: true })).toHaveCount(0)
  expect(attempts).toBe(3)
})

test('member can retry a failed cancellation from a direct membership QR link', async ({ page }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.member)
  await page.route('**/api/orders/99701', route => route.fulfill({ json: {
    id: 99701, orderCode: 'DH00099701', orderType: 'MEMBERSHIP', amount: 20000,
    status: 'PENDING', qrContent: 'qr-test', createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  } }))
  let attempts = 0
  await page.route('**/api/orders/99701/cancel', route => {
    expect(route.request().method()).toBe('POST')
    attempts += 1
    return attempts === 1
      ? route.fulfill({ status: 503, json: { message: 'Chưa thể hủy mã QR.' } })
      : route.fulfill({ status: 204 })
  })
  await page.goto('/member/payments/qr?orderId=99701')
  const cancel = page.getByRole('button', { name: 'HỦY ĐƠN CHƯA THANH TOÁN' })
  // Cancelling is confirmed first; the confirmation button sends the one request.
  const confirm = () => page.getByRole('dialog').getByRole('button', { name: 'HỦY ĐƠN', exact: true }).click()
  await cancel.click()
  await confirm()
  await expect(page.getByText('Không thể hủy đơn', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/payments\/qr/)
  await cancel.click()
  await confirm()
  await expect(page).toHaveURL(/\/member\/memberships$/)
  expect(attempts).toBe(2)
})
