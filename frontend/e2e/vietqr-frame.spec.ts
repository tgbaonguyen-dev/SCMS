import { expect, test } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS } from './helpers/auth.ts'

for (const role of ['member', 'receptionist'] as const) {
  test(`VietQR frame is visible for ${role} on a pending order`, async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS[role])
    await page.route('**/api/orders/99701', route => route.fulfill({ json: {
      id: 99701, orderCode: 'DH00099701', orderType: 'MEMBERSHIP', amount: 20000,
      status: 'PENDING', qrContent: 'QR-99701', createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 900000).toISOString(),
    } }))
    const path = role === 'member' ? '/member/payments/qr' : '/reception/orders'
    await page.goto(path + '?orderId=99701')
    const frame = page.getByRole('figure', { name: 'VietQR' })
    await expect(frame.getByRole('img', { name: /Mã VietQR/ })).toBeVisible()
    await expect(frame.getByText('KINETRA')).toBeVisible()
  })
}
