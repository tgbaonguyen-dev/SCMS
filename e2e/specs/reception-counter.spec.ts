import { chooseOption } from '../helpers/base-ui-select.ts'
import { pickDate } from '../helpers/date-picker.ts'
import { expect, test } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS } from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of e2e/runner.mjs (see helpers/write-guard.ts).
installWriteGuard()

test('reception can open the counter and find a seeded member', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.receptionist)
  await page.getByRole('button', { name: 'Tra cứu, Check-in & Bán gói tại quầy' }).click()
  await page.getByLabel(/Tên, mã học viên/).fill(SEEDED_ACCOUNTS.member.email)
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await expect(page.getByRole('button', { name: /member.an@kinetra.local/ })).toBeVisible()
})

test('counter uses the public registration fields and asks for an emergency contact only for minors', async ({ page }) => {
  const labels = ['Họ và tên', 'Email (định danh duy nhất)', 'Ngày sinh', 'Giới tính', 'Số điện thoại liên hệ (tùy chọn)']
  await page.goto('/register')
  for (const label of labels) await expect(page.getByLabel(label)).toBeVisible()
  await loginCached(page, SEEDED_ACCOUNTS.receptionist)
  await page.goto('/reception/counter')
  await page.getByTestId('nav-/reception/counter?register=1').click()
  for (const label of labels) await expect(page.getByLabel(label)).toBeVisible()
  const contact = page.getByLabel('Họ tên người liên hệ')
  await expect(contact).toHaveCount(0)
  await pickDate(page.getByLabel('Ngày sinh'), '2020-05-01')
  await expect(contact).toBeVisible()
  await contact.fill('Nguyễn Minh')
  await expect(page.getByLabel('Số điện thoại người liên hệ')).toHaveAttribute('required', '')
  await pickDate(page.getByLabel('Ngày sinh'), '2000-05-01')
  await expect(contact).toHaveCount(0)
  await page.getByLabel(labels[0]).fill('Nguyễn Minh An')
  await page.getByLabel(labels[1]).fill('counter-fields@example.test')
  await chooseOption(page.getByLabel(labels[3]), 'Khác')
  await page.getByLabel(labels[4]).fill('0912 345 678')
  await page.route('**/api/members/register-on-behalf', route => route.fulfill({ status: 409, json: { message: 'Email đã đăng ký.' } }))
  const request = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/register-on-behalf'))
  await page.getByRole('button', { name: 'Tạo tài khoản học viên', exact: true }).click()
  expect((await request).postDataJSON()).toEqual({
    fullName: 'Nguyễn Minh An', email: 'counter-fields@example.test', gender: 'OTHER',
    dateOfBirth: '2000-05-01', phone: '0912345678',
  })
})

for (const [kind, method] of [['plan', 'VIETQR'], ['class', 'FREE']] as const) {
  test('pending activation member can use the desk for ' + method, async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    const member = { id: 27, fullName: 'Nguyễn Minh An', memberCode: 'M000027', email: 'counter@example.test', status: 'PENDING_ACTIVATION' }
    const product = { id: 9, name: 'Sản phẩm tại quầy', price: method === 'FREE' ? 0 : 60000 }
    const order = { id: 74, orderCode: 'DH000074', orderType: 'MEMBERSHIP', memberId: member.id, memberName: member.fullName,
      amount: product.price, status: 'PENDING', createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 900000).toISOString(),
      qrContent: method === 'VIETQR' ? 'TEST-QR-74' : null }
    if (method === 'FREE') {
      await page.route('**/api/auth/me', async route => {
        const response = await route.fetch()
        await route.fulfill({ json: { ...await response.json(), permissions: ['member.view', 'member.register', 'enrollment.create'] } })
      })
    }
    await page.route('**/api/members/27', route => route.fulfill({ json: { ...member, activeClasses: [] } }))
    await page.route('**/api/members/register-on-behalf', route => route.fulfill({ status: 201, json: member }))
    await page.route('**/api/public/membership-plans', route => route.fulfill({ json: [{ ...product, durationDays: 30 }] }))
    await page.route('**/api/memberships/preview', route => route.fulfill({ json: {
      startDate: '2027-01-01', endDate: '2027-01-31', price: product.price, totalRemainingDays: 30, maxRemainingDays: 180, exceeds180DayCap: false } }))
    await page.route('**/api/public/classes?**', route => route.fulfill({ json: { items: [product], totalCount: 1 } }))
    const endpoint = kind === 'plan' ? '/api/memberships/purchase' : '/api/enrollments'
    await page.route('**' + endpoint, route => route.fulfill({ json: { orderId: method === 'FREE' ? null : order.id } }))
    let issued = 0
    await page.route('**/api/orders/74/qr', route => { issued++; return route.fulfill({ json: { qrContent: 'TEST-QR-74' } }) })
    await page.route('**/api/orders/74', route => route.fulfill({ json: order }))
    await page.route('**/api/orders?**', route => route.fulfill({ json: { items: [order], totalCount: 1 } }))
    await page.goto('/reception/counter')
    await page.getByTestId('nav-/reception/counter?register=1').click()
    await page.getByLabel('Họ và tên').fill(member.fullName)
    await page.getByLabel('Email (định danh duy nhất)').fill(member.email)
    await pickDate(page.getByLabel('Ngày sinh'), '2000-04-11')
    await chooseOption(page.getByLabel('Giới tính'), 'Khác')
    await page.getByRole('button', { name: 'Tạo tài khoản học viên', exact: true }).click()
    await expect(page.getByText('Chưa kích hoạt', { exact: false })).toBeVisible()
    await chooseOption(page.getByLabel('Loại đơn'), kind === 'plan' ? 'Gói thành viên' : 'Đăng ký lớp')
    if (kind === 'plan') {
      const submission = page.waitForRequest(request => new URL(request.url()).pathname === endpoint)
      await page.getByRole('button', { name: 'Tạo mã VietQR', exact: true }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByText('Ngày hết hạn mới')).toBeVisible()
      await dialog.getByTestId('counter-confirm-qr').click()
      const body = (await submission).postDataJSON()
      expect(body.memberId).toBe(member.id)
      expect(body.paymentMethod).toBe('VIETQR')
      await expect(page).toHaveURL(/reception\/orders\?orderId=74/)
      const qr = page.getByRole('img', { name: 'Mã VietQR thanh toán tại quầy' })
      await expect(qr).toBeVisible()
      await page.getByRole('button', { name: 'Quay lại danh sách đơn' }).click()
      await page.getByRole('button', { name: order.orderCode, exact: true }).click()
      await expect(qr).toBeVisible()
    } else {
      await chooseOption(page.getByLabel('Lớp học'), /Sản phẩm tại quầy/)
      const submission = page.waitForRequest(request => new URL(request.url()).pathname === endpoint)
      await page.getByRole('button', { name: 'Xác nhận đăng ký' }).click()
      const body = (await submission).postDataJSON()
      expect(body.memberId).toBe(member.id)
      expect(body.paymentMethod).toBeUndefined()
      await expect(page.getByRole('status')).toContainText('Đã đăng ký lớp miễn phí')
    }
    expect(issued).toBe(method === 'VIETQR' ? 1 : 0)
  })
}

test('reception marks cancelled and expired orders with distinct status dots', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.receptionist)
  await page.goto('/reception/orders')
  for (const [status, label, color] of [
    ['CANCELLED', 'Đã hủy', 'rgb(240, 71, 71)'],
    ['EXPIRED', 'Hết hạn', 'rgb(148, 148, 148)'],
  ]) {
    const result = page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === '/api/orders' && url.searchParams.get('status') === status
    })
    await chooseOption(page.getByRole('combobox', { name: /Trạng thái/ }), label)
    const response = await result
    expect(response.ok()).toBe(true)
    const { items } = await response.json() as { items: { orderCode: string; status: string }[] }
    for (const item of items) {
      expect(item.status).toBe(status)
      const row = page.getByRole('row').filter({ has: page.getByRole('button', { name: item.orderCode, exact: true }) })
      const indicator = row.locator('[data-status-dot]')
      await expect(indicator).toHaveText(label)
      await expect(indicator.locator('[aria-hidden]')).toHaveCSS('background-color', color)
    }
  }
})
