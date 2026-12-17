import { chooseOption } from '../helpers/base-ui-select.ts'
import { expect, test, type Page } from '@playwright/test'
import { loginCached, loginViaUi, SEEDED_ACCOUNTS } from '../helpers/auth.ts'

const history = /\/api\/transactions\?/
const next = (page: Page) => page.getByTestId('transaction-pages').getByTestId('pagination-next')

async function readHistory(page: Page, open: () => Promise<unknown>) {
  const finished = page.waitForEvent('requestfinished', request => history.test(request.url()))
  await open()
  const result = await (await finished).response()
  if (!result) throw new Error('Transaction history request completed without a response')
  expect(result.status()).toBe(200)
  const query = new URL(result.url()).searchParams
  expect([...query.keys()].sort()).toEqual(['page', 'pageSize'])
  expect(query.get('pageSize')).toBe('5')
  const data = await result.json() as {
    items: {
      orderCode: string; transactionCode: string | null; method: string
      amount: number; qrCreatedAt: string | null; paidAt: string | null
    }[]
    totalCount: number
  }
  const rows = page.getByRole('rowheader')
  await expect(rows).toHaveText(data.items.map(item => item.orderCode))
  const first = data.items[0]
  if (first) {
    const row = page.locator('tbody tr').first()
    const cells = row.getByRole('cell')
    const manager = new URL(page.url()).pathname.startsWith('/manager/')
    if (manager) await expect(cells.nth(0)).toHaveText(first.transactionCode ?? '—')
    await expect(cells.nth(manager ? 1 : 0)).toHaveText(first.method === 'CASH' ? 'Tiền mặt' : 'Chuyển khoản VietQR')
    await expect(cells.nth(manager ? 2 : 1)).toContainText(first.amount.toLocaleString('vi-VN') + ' ₫')
    await expect(row.locator('time')).toHaveCount(Number(manager && Boolean(first.qrCreatedAt)) + Number(Boolean(first.paidAt)))
    if (first.paidAt) await expect(cells.nth(manager ? 4 : 2).locator('time')).toHaveAttribute('datetime', first.paidAt)
  }
  if (data.items.length === 0) await expect(page.getByText('Chưa có giao dịch.')).toBeVisible()
  return data
}

test('real history matches each signed-in member and the manager can see both', async ({ browser }) => {
  test.setTimeout(60_000)
  const accounts = [
    SEEDED_ACCOUNTS.member,
    { ...SEEDED_ACCOUNTS.member, email: 'member.linh@kinetra.local' },
    SEEDED_ACCOUNTS.manager,
  ]
  const histories: Set<string>[] = []
  for (const account of accounts) {
    const page = await browser.newPage()
    try {
      await loginCached(page, account)
      const path = account.homePath + '/transactions'
      const group = account.homePath === '/member' ? 'Gói & Thanh Toán' : 'Tài Chính'
      await page.getByRole('button', { name: 'Mục ' + group }).click()
      const label = account.homePath === '/manager' ? 'Lịch Sử Giao Dịch & Hoàn Tiền' : 'Lịch Sử Giao Dịch'
      let data = await readHistory(page, () => page.getByRole('button', { name: label, exact: true }).click())
      await expect(page).toHaveURL(new RegExp(path + '$'))
      const orders = new Set(data.items.map(item => item.orderCode))
      let count = data.items.length
      while (count < data.totalCount) {
        data = await readHistory(page, () => next(page).click())
        expect(data.items.length).toBeGreaterThan(0)
        data.items.forEach(item => orders.add(item.orderCode))
        count += data.items.length
      }
      await expect(next(page)).toBeDisabled()
      histories.push(orders)
      await page.goto(account.homePath === '/member' ? '/manager/transactions' : '/member/transactions')
      await expect(page.getByTestId('error-status-403')).toBeVisible()
    } finally {
      await page.close()
    }
  }
  const [an, linh, manager] = histories
  for (const code of an) {
    expect(linh.has(code)).toBe(false)
    expect(manager.has(code)).toBe(true)
  }
  for (const code of linh) expect(manager.has(code)).toBe(true)
})

test('mobile history recovers from an error and renders empty and unpaid states', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await loginCached(page, SEEDED_ACCOUNTS.member)
  let state: 'error' | 'empty' | 'unpaid' = 'error'
  await page.route(history, route => {
    if (state === 'error') return route.fulfill({ status: 503, json: { message: 'Tạm thời gián đoạn.' } })
    const items = state === 'empty' ? [] : [{
      orderId: 7, orderCreatedAt: '2026-12-06T17:20:00Z', providerTxnId: null,
      orderCode: 'DH00000007', transactionCode: null, method: 'VIETQR', amount: 20000,
      qrCreatedAt: '2026-12-06T17:23:00Z', paidAt: null, status: 'CANCELLED',
    }]
    return route.fulfill({ json: { items, totalCount: items.length, page: 1, pageSize: 5 } })
  })
  await page.goto('/member/transactions')
  await expect(page.getByRole('alert')).toContainText('Tạm thời gián đoạn.')
  state = 'empty'
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByText('Chưa có giao dịch.')).toBeVisible()
  state = 'unpaid'
  await page.reload()
  const row = page.getByRole('row', { name: /DH00000007/ })
  await expect(row.getByText('—', { exact: true })).toHaveCount(1)
  await expect(row).toContainText('20.000 ₫')
  await expect(row).toContainText('Đã hủy')
  await expect(row.locator('time')).toHaveCount(0)
  await row.getByRole('button', { name: 'DH00000007' }).click()
  const detail = page.getByRole('dialog', { name: 'Chi tiết giao dịch' })
  await expect(detail).toContainText('07/12/2026 00:20')
  await expect(detail).toContainText('07/12/2026 00:23')
  await expect(detail).toContainText('Mã giao dịch')
  await detail.getByRole('button', { name: 'Đóng hộp thoại' }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

for (const role of ['manager', 'member'] as const) {
  test(role + ' transaction history uses the counter status colors', async ({ page }) => {
    const account = SEEDED_ACCOUNTS[role]
    // Keep unrelated dashboard requests from sending the fixture token to the real API.
    await page.route(url => url.pathname.startsWith('/api/'), route => route.abort())
    const user = { id: 1, fullName: 'Demo', email: account.email, roleCode: role.toUpperCase(), permissions: [] }
    await page.route('**/api/auth/login', route => route.fulfill({ json: {
      user, accessToken: 'test-session', expiresAt: new Date(Date.now() + 3600000).toISOString(),
    } }))
    await page.route('**/api/auth/me', route => route.fulfill({ json: user }))
    await page.route(history, route => route.fulfill({ json: {
      items: ['CANCELLED', 'EXPIRED'].map(status => ({
        orderCode: status, method: 'VIETQR', status, amount: 20000,
        transactionCode: null, qrCreatedAt: null, paidAt: null,
      })),
      page: 1, pageSize: 5, totalCount: 2,
    } }))
    await loginViaUi(page, account)
    await page.goto(account.homePath + '/transactions')
    for (const [tone, label, color] of [
      ['danger', 'Đã hủy', 'rgb(240, 71, 71)'],
      ['muted', 'Hết hạn', 'rgb(148, 148, 148)'],
    ]) {
      const status = page.locator(`tbody [data-status-dot="${tone}"]`)
      await expect(status).toHaveText(label)
      await expect(status.locator('[aria-hidden]')).toHaveCSS('background-color', color)
      if (role === 'manager') await expect(status).toHaveCSS('color', color)
    }
  })
}

test('manager filters refunded transactions and views the member and provider reference', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.route(history, route => {
    const params = new URL(route.request().url()).searchParams
    const items = params.get('keyword') === 'M000009' && params.get('status') === 'REFUNDED' && params.get('method') === 'VIETQR'
      ? [{ orderId: 7, orderCode: 'DH000007', orderCreatedAt: '2026-12-06T17:20:00Z', memberName: 'Nguyễn An', memberCode: 'M000009',
          amount: 20000, method: 'VIETQR', status: 'REFUNDED', transactionCode: 'TX07', providerTxnId: 'PAYOS07',
          qrCreatedAt: '2026-12-06T17:21:00Z', paidAt: '2026-12-06T17:23:00Z' }] : []
    return route.fulfill({ json: { items, totalCount: items.length, page: 1, pageSize: 5 } })
  })
  await page.goto('/manager/transactions')
  await page.getByLabel('Tìm giao dịch').fill('M000009')
  await chooseOption(page.getByRole('combobox', { name: /^Phương thức/ }), 'Chuyển khoản VietQR')
  await chooseOption(page.getByRole('combobox', { name: /^Trạng thái/ }), 'Đã hoàn tiền')
  await page.getByRole('button', { name: 'Lọc giao dịch' }).click()
  await page.getByRole('button', { name: 'DH000007' }).click()
  const detail = page.getByRole('dialog')
  for (const value of ['Nguyễn An', 'M000009', 'Đã hoàn tiền', 'PAYOS07', '07/12/2026 00:23']) {
    await expect(detail).toContainText(value)
  }
})

test('member sorts and filters transaction history via real API', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.member)
  await page.goto('/member/transactions')

  const sortedDescRes = page.waitForResponse(
    (res) =>
      res.url().includes('/api/transactions') &&
      res.url().includes('sortBy=amount') &&
      res.url().includes('sortDir=desc'),
  )
  await chooseOption(page.getByRole('combobox', { name: /^Sắp xếp/ }), 'Số tiền: Cao → Thấp')
  const descResponse = await sortedDescRes
  expect(descResponse.status()).toBe(200)
  const descJson = (await descResponse.json()) as { items: Array<{ amount: number }> }
  expect(descJson.items.length).toBeGreaterThan(1)
  for (let i = 1; i < descJson.items.length; i += 1) {
    expect(descJson.items[i].amount).toBeLessThanOrEqual(descJson.items[i - 1].amount)
  }

  const sortedAscRes = page.waitForResponse(
    (res) =>
      res.url().includes('/api/transactions') &&
      res.url().includes('sortBy=date') &&
      res.url().includes('sortDir=asc'),
  )
  await chooseOption(page.getByRole('combobox', { name: /^Sắp xếp/ }), 'Thanh toán: Cũ nhất')
  expect((await sortedAscRes).status()).toBe(200)

  const resetReq = page.waitForRequest((req) => req.url().includes('/api/transactions'))
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  const resetParams = new URL((await resetReq).url()).searchParams
  expect(resetParams.get('sortBy')).toBeNull()
  expect(resetParams.get('sortDir')).toBeNull()
})

test('member sorts receipts by amount across all pages', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.member)
  await page.goto('/member/receipts')
  await expect(page.getByRole('button', { name: 'Sao chép mã biên nhận' })).toBeVisible()

  const allPagesLoaded = page.waitForResponse((res) => res.url().includes('/api/invoices') && res.status() === 200)
  await chooseOption(page.getByRole('combobox', { name: 'Sắp xếp biên nhận' }), 'Số tiền: Thấp → Cao')
  await allPagesLoaded
  const rowAmounts = page.getByTestId('receipt-amount')
  await expect(rowAmounts.first()).toBeVisible()
  const amountTexts = await rowAmounts.allInnerTexts()
  const amounts = amountTexts.map((text) => Number(text.replace(/[^\d]/g, '')))
  expect(amounts.length).toBeGreaterThan(1)
  for (let i = 1; i < amounts.length; i += 1) {
    expect(amounts[i]).toBeGreaterThanOrEqual(amounts[i - 1])
  }
})
