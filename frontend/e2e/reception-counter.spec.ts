import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { loginViaUi, SEEDED_ACCOUNTS } from './helpers/auth.ts'

test('reception can open the counter and find a seeded member', async ({ page }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
  await page.getByRole('button', { name: 'Phục vụ tại quầy' }).click()
  await page.getByLabel(/Tên, mã học viên/).fill(SEEDED_ACCOUNTS.member.email)
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await expect(page.getByRole('button', { name: /member.an@kinetra.local/ })).toBeVisible()
})

test('counter uses the public registration fields and asks for an emergency contact only for minors', async ({ page }) => {
  const labels = ['Họ và tên', 'Email (định danh duy nhất)', 'Ngày sinh', 'Giới tính', 'Số điện thoại liên hệ (tùy chọn)']
  await page.goto('/register')
  for (const label of labels) await expect(page.getByLabel(label)).toBeVisible()
  await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
  await page.goto('/reception/counter')
  await page.getByRole('button', { name: 'Thêm học viên' }).click()
  for (const label of labels) await expect(page.getByLabel(label)).toBeVisible()
  const contact = page.getByLabel('Họ tên người liên hệ')
  await expect(contact).toHaveCount(0)
  await page.getByLabel('Ngày sinh').fill('2020-05-01')
  await expect(contact).toBeVisible()
  await contact.fill('Nguyễn Minh')
  await expect(page.getByLabel('Số điện thoại người liên hệ')).toHaveAttribute('required', '')
  await page.getByLabel('Ngày sinh').fill('2000-05-01')
  await expect(contact).toHaveCount(0)
  await page.getByLabel(labels[0]).fill('Nguyễn Minh An')
  await page.getByLabel(labels[1]).fill('counter-fields@example.test')
  await page.getByLabel(labels[3]).selectOption('Other')
  await page.getByLabel(labels[4]).fill('0912 345 678')
  await page.route('**/api/auth/register/send-otp', route => route.fulfill({ status: 409, json: { message: 'Email đã đăng ký.' } }))
  const request = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/register/send-otp'))
  await page.getByRole('button', { name: /Gửi mã OTP/i }).click()
  expect((await request).postDataJSON()).toEqual({
    fullName: 'Nguyễn Minh An', email: 'counter-fields@example.test', gender: 'OTHER',
    dateOfBirth: '2000-05-01', phone: '0912345678',
  })
})

for (const item of ['plan', 'class'] as const) {
test('new counter member can order a ' + item + ' after OTP activation and reopen its QR', async ({ page }) => {
  test.skip(process.env.E2E_DESK_FIXTURE !== 'true', 'Requires disposable database and fake payment gateway')
  await loginViaUi(page, {
    ...SEEDED_ACCOUNTS.receptionist,
    email: process.env.E2E_DESK_RECEPTION_EMAIL ?? SEEDED_ACCOUNTS.receptionist.email,
  })
  await page.goto('/reception/counter')
  await page.getByRole('button', { name: 'Thêm học viên' }).click()
  await page.getByLabel('Họ và tên').fill('Nguyễn Minh An')
  const email = 'counter-' + crypto.randomUUID() + '@example.test'
  await page.getByLabel('Email (định danh duy nhất)').fill(email)
  await page.getByLabel('Ngày sinh').fill('2000-04-11')
  await page.getByLabel('Giới tính').selectOption('Other')
  await page.getByRole('button', { name: /Gửi mã OTP/i }).click()
  const inbox = process.env.E2E_DESK_PICKUP_DIR
  if (!inbox) throw new Error('Set E2E_DESK_PICKUP_DIR to the disposable backend pickup directory.')
  const otp = page.getByRole('group', { name: /Mã xác minh OTP/ })
  await expect(otp).toBeVisible()
  let code = ''
  await expect.poll(async () => {
    for (const name of await readdir(inbox)) {
      if (!name.endsWith('.eml')) continue
      const mail = await readFile(join(inbox, name), 'utf8')
      if (mail.includes('To: ' + email)) code = /OTP: ([0-9]{6})/.exec(mail)?.[1] ?? ''
    }
    return code.length
  }).toBe(6)
  await otp.locator('input').first().fill(code)
  await page.getByRole('button', { name: /Xác minh OTP/i }).click()
  await page.getByRole('button', { name: 'Tạo tài khoản học viên', exact: true }).click()
  await expect(page.getByText('Đã tạo tài khoản và gửi mật khẩu tạm qua email. Học viên sẽ đổi mật khẩu khi đăng nhập lần đầu.')).toBeVisible()
  await page.getByLabel('Loại đơn').selectOption(item)
  const products = page.locator('select[name="product"]')
  await expect(products.locator('option').nth(1)).toBeAttached()
  await products.selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Xác nhận đăng ký' }).click()
  await expect(page).toHaveURL(/reception\/orders\?orderId=\d+/)
  const qr = page.getByRole('img', { name: 'Mã VietQR thanh toán tại quầy' })
  await expect(qr).toBeVisible()
  const orderSummary = await page.locator('h2').innerText()
  await page.goto('/reception/orders')
  await page.getByRole('button', { name: orderSummary.split(' · ')[0], exact: true }).click()
  await expect(qr).toBeVisible()
})
}

test('reception shows cancelled orders in red and expired orders in yellow', async ({ page }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
  await page.goto('/reception/orders')
  for (const [status, label, color] of [
    ['CANCELLED', 'Đã hủy', 'rgb(240, 71, 71)'],
    ['EXPIRED', 'Hết hạn', 'rgb(245, 173, 36)'],
  ]) {
    const result = page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === '/api/orders' && url.searchParams.get('status') === status
    })
    await page.getByRole('combobox', { name: /Trạng thái/ }).selectOption(status)
    const response = await result
    expect(response.ok()).toBe(true)
    const { items } = await response.json() as { items: { orderCode: string; status: string }[] }
    for (const item of items) {
      expect(item.status).toBe(status)
      const row = page.getByRole('row').filter({ has: page.getByRole('button', { name: item.orderCode, exact: true }) })
      await expect(row.getByText(label, { exact: true })).toHaveCSS('color', color)
    }
  }
})
