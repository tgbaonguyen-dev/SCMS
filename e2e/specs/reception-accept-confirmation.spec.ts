import { expect, test, type Page } from '@playwright/test'
import { installApiMock, seedSession } from '../helpers/mock-backend.ts'

// Mocked and backend-independent: the queue and the resolve endpoint are answered here and every write is counted, never sent.

const RESOLVE = /\/api\/billing\/needs-action\/\d+\/resolve$/

const queueItem = {
  type: 'ORDER', id: 4101, orderId: 4101, memberId: 77, memberName: 'Trần Thị Bình', email: 'binh@example.com',
  phone: null, orderCode: 'DH00004101', receivedAmount: 1_250_000, reason: 'AMOUNT_MISMATCH',
  orderType: 'MEMBERSHIP', createdAt: '2026-12-14T03:00:00Z',
}

async function openQueue(page: Page, item: Omit<typeof queueItem, 'orderType'> & { orderType?: string } = queueItem) {
  const api = await installApiMock(page)
  await seedSession(page, { role: 'Receptionist', permissions: ['payment.resolve'] })
  await page.route('**/api/billing/needs-action?**', (route) => route.fulfill({
    json: { items: [item], totalCount: 1, page: 1, pageSize: 50 },
  }))
  await page.route('**/api/billing/needs-action/4101/resolve', (route) => route.fulfill({
    json: { order: { id: 4101, memberId: 77, status: 'RESOLVED' }, differenceOrder: null },
  }))
  await page.goto('/reception/needs-action')
  await expect(page.getByRole('button', { name: 'Chấp nhận đơn' })).toBeVisible()
  return api
}

test.describe('accepting a payment in the needs-action queue', () => {
  test('the confirmation shows the order code, member, order type and the amount actually received', async ({ page }) => {
    const api = await openQueue(page)
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    const dialog = page.getByTestId('accept-confirm-dialog')
    await expect(dialog).toBeVisible()
    await expect(page.getByTestId('accept-order-code')).toHaveText('DH00004101')
    await expect(page.getByTestId('accept-member')).toContainText('Trần Thị Bình')
    await expect(page.getByTestId('accept-order-type')).toContainText('Gói thành viên')
    await expect(page.getByTestId('accept-received-amount')).toContainText('1.250.000')
    // Opening the dialog never calls the backend.
    expect(api.writes).toHaveLength(0)
  })

  test('going back sends nothing, and Escape sends nothing', async ({ page }) => {
    const api = await openQueue(page)
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await page.getByRole('button', { name: 'Quay lại' }).click()
    await expect(page.getByTestId('accept-confirm-dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('accept-confirm-dialog')).toHaveCount(0)
    expect(api.writes).toHaveLength(0)
  })

  test('confirming sends exactly one ACCEPT and removes the item from the queue', async ({ page }) => {
    const api = await openQueue(page)
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await page.getByRole('button', { name: 'Xác nhận chấp nhận' }).click()
    await expect.poll(() => api.writesTo(RESOLVE).length).toBe(1)
    expect(api.writes).toHaveLength(1)
    expect(api.writes[0]).toMatchObject({ method: 'POST', path: '/api/billing/needs-action/4101/resolve', body: { action: 'ACCEPT' } })
    await expect(page.getByRole('button', { name: 'Chấp nhận đơn' })).toHaveCount(0)
    await expect(page.getByTestId('accept-confirm-dialog')).toHaveCount(0)
  })

  test('a double click on confirm still sends one request', async ({ page }) => {
    const api = await openQueue(page)
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await page.getByRole('button', { name: 'Xác nhận chấp nhận' }).dblclick()
    await expect.poll(() => api.writesTo(RESOLVE).length).toBeGreaterThanOrEqual(1)
    await page.waitForTimeout(300)
    expect(api.writesTo(RESOLVE)).toHaveLength(1)
  })

  test('a rejected accept keeps the item and shows the server message', async ({ page }) => {
    const api = await openQueue(page)
    await page.route('**/api/billing/needs-action/4101/resolve', (route) => route.fulfill({
      status: 409, json: { message: 'Đơn đã được xử lý bởi người khác.', code: 'CONFLICT' },
    }))
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await page.getByRole('button', { name: 'Xác nhận chấp nhận' }).click()
    await expect(page.getByText('Đơn đã được xử lý bởi người khác.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Chấp nhận đơn' })).toBeVisible()
    expect(api.writesTo(RESOLVE)).toHaveLength(1)
  })

  test('an incomplete queue item cannot authorize an ACCEPT', async ({ page }) => {
    const api = await openQueue(page, { ...queueItem, orderType: undefined })
    await page.getByRole('button', { name: 'Chấp nhận đơn' }).click()
    await expect(page.getByRole('button', { name: 'Xác nhận chấp nhận' })).toBeDisabled()
    await expect(page.getByTestId('accept-confirm-dialog')).toContainText('Thiếu thông tin xác thực')
    expect(api.writesTo(RESOLVE)).toHaveLength(0)
  })
})
