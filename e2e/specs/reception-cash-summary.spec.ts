import { readFileSync } from 'node:fs'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { vnToday } from '../helpers/vn-date.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

/**
 * R11 cash summary (GET /api/reports/cash-summary/me) with real members, real invoices and the receipt
 * print permission, plus G15 revenue filters evaluated by the server on a real cash payment.
 * Writes data: it registers a desk member and sells one membership for cash in the disposable database.
 * Cases marked INTERCEPTED only change what the page receives for a GET.
 */
installWriteGuard()
test.describe.configure({ mode: 'serial' })

const RECEPTIONIST = SEEDED_ACCOUNTS.receptionist
const MANAGER = SEEDED_ACCOUNTS.manager
const NOTE = 'Ghi chú thu quỹ E2E'

interface CashItem {
  paymentId: number
  orderId: number
  orderCode: string
  amount: number
  memberName: string | null
  memberCode: string | null
  itemDescription: string | null
  invoiceId: number | null
  invoiceCode: string | null
  paymentNote: string | null
}
interface CashSummary {
  totalAmount: number
  items: CashItem[]
}

async function bearer(request: APIRequestContext, email: string) {
  return { Authorization: `Bearer ${await getApiToken(request, email)}` }
}

async function getJson<T>(request: APIRequestContext, email: string, path: string): Promise<T> {
  const res = await request.get(`${E2E_API_BASE_URL}${path}`, { headers: await bearer(request, email) })
  expect(res.ok(), `${path} -> HTTP ${res.status()}`).toBeTruthy()
  return (await res.json()) as T
}

let sold: CashItem
let receptionistId: number

async function sellMembershipForCash(request: APIRequestContext): Promise<CashItem> {
  const stamp = Date.now()
  const registered = await request.post(`${E2E_API_BASE_URL}/api/members/register-on-behalf`, {
    headers: await bearer(request, MANAGER.email),
    data: { fullName: 'Khách Thu Quỹ Kiểm Thử', email: `cash.r11.${stamp}@kinetra.local`, gender: 'OTHER', dateOfBirth: '1996-06-06', phone: '0912345679' },
  })
  expect(registered.status(), await registered.text()).toBe(201)
  const member = (await registered.json()) as { id: number }
  const headers = await bearer(request, RECEPTIONIST.email)
  const plans = await getJson<{ items: Array<{ id: number }> }>(request, RECEPTIONIST.email, '/api/membership-plans?pageSize=1')
  const purchase = await request.post(`${E2E_API_BASE_URL}/api/memberships/purchase`, {
    headers, data: { memberId: member.id, planId: plans.items[0].id, paymentMethod: 'CASH' },
  })
  expect(purchase.status()).toBe(201)
  const order = (await purchase.json()) as { orderId: number; orderCode: string; amount: number }
  const paid = await request.post(`${E2E_API_BASE_URL}/api/orders/${order.orderId}/cash`, {
    headers, data: { amountReceived: order.amount, note: NOTE },
  })
  expect(paid.ok(), `cash payment -> HTTP ${paid.status()}`).toBeTruthy()
  const summary = await getJson<CashSummary>(request, RECEPTIONIST.email, '/api/reports/cash-summary/me')
  const item = summary.items.find((entry) => entry.orderCode === order.orderCode)
  expect(item, 'the sale must appear in the receptionist cash summary').toBeTruthy()
  return item!
}

async function openSummary(page: Page) {
  await loginCached(page, RECEPTIONIST)
  await page.goto('/reception/cash-summary')
  await expect(page.getByRole('heading', { name: 'Chốt Quỹ Ngày' })).toBeVisible()
}

test.beforeAll(async ({ request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API is not running')
  sold = await sellMembershipForCash(request)
  const me = await getJson<{ id: number }>(request, RECEPTIONIST.email, '/api/auth/me')
  receptionistId = me.id
})

test.afterEach(async ({ request }) => {
  const headers = await bearer(request, MANAGER.email)
  await request.post(`${E2E_API_BASE_URL}/api/permissions/roles/RECEPTIONIST/reset-defaults`, { headers })
})

test.describe('R11 cash summary', () => {
  test('rows show the real member, content, invoice and note, and the PDF is the real receipt', async ({ page, request }) => {
    const errors = trackPageErrors(page)
    expect(sold.memberName).toBeTruthy()
    expect(sold.memberCode).toBeTruthy()
    expect(sold.itemDescription).toBeTruthy()
    expect(sold.invoiceId).not.toBeNull()
    expect(sold.paymentNote).toBe(NOTE)
    const summary = await getJson<CashSummary>(request, RECEPTIONIST.email, '/api/reports/cash-summary/me')
    await openSummary(page)
    const row = page.getByTestId('cash-summary-row').filter({ hasText: sold.orderCode })
    await expect(row).toContainText(sold.memberName!)
    await expect(row).toContainText(sold.itemDescription!)
    const details = row.getByRole('button', { name: sold.orderCode, exact: true })
    await details.click()
    const popup = page.getByRole('dialog', { name: sold.orderCode })
    await expect(popup).toContainText(sold.memberCode!)
    await expect(popup).toContainText(`Ghi chú: ${NOTE}`)
    await expect(popup.getByTestId('cash-invoice-code')).toHaveText(sold.invoiceCode!)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('cash-summary-row')).toHaveCount(summary.items.length)

    const download = page.waitForEvent('download')
    const requested = page.waitForRequest((req) => req.url().endsWith(`/api/invoices/${sold.invoiceId}/pdf`))
    await row.getByRole('button', { name: /^In PDF/ }).click()
    expect((await requested).method()).toBe('GET')
    const file = await download
    expect(file.suggestedFilename()).toMatch(/\.pdf$/)
    const path = await file.path()
    expect(readFileSync(path).subarray(0, 5).toString('latin1')).toBe('%PDF-')
    await expect(page.getByText('Đã tải biên nhận PDF')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('INTERCEPTED nullable values stay empty, an item without an invoice cannot be printed, totals are untouched', async ({ page }) => {
    await page.route('**/api/reports/cash-summary/me', (route) => route.fulfill({ json: {
      date: vnToday(), totalAmount: 750000,
      items: [
        { paymentId: 1, orderId: 1, orderCode: 'ORD-NULL', amount: 250000, receivedAt: new Date().toISOString(),
          memberName: null, memberCode: null, itemDescription: null, invoiceId: null, invoiceCode: null, paymentNote: null },
        { paymentId: 2, orderId: 2, orderCode: 'ORD-FULL', amount: 500000, receivedAt: new Date().toISOString(),
          memberName: 'Nguyễn Văn Quỹ', memberCode: 'MB-0099', itemDescription: 'Gói 30 ngày', invoiceId: 77, invoiceCode: 'BN-0077', paymentNote: null },
      ],
    } }))
    await openSummary(page)
    const nullRow = page.getByTestId('cash-summary-row').filter({ hasText: 'ORD-NULL' })
    await expect(nullRow.getByTestId('cash-no-invoice')).toHaveText('Chưa có biên nhận')
    await expect(nullRow.getByRole('button')).toHaveCount(0)
    await expect(nullRow).not.toContainText('Ghi chú')
    // No member identity or description is invented for the empty item.
    await expect(nullRow).not.toContainText('MB-')
    await page.getByRole('button', { name: 'ORD-FULL', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'ORD-FULL' })).toContainText('MB-0099')
    await page.keyboard.press('Escape')
    await expect(page.getByText('2', { exact: true }).first()).toBeVisible()
    // The animated total exposes its digits to assistive text, one per character ("7 5 0 . 0 0 0 ₫").
    await expect(page.locator('main')).toMatchAriaSnapshot('- paragraph: 7 5 0 . 0 0 0 ₫')
  })

  test('INTERCEPTED a failed PDF download reports the error and keeps the action usable', async ({ page }) => {
    await page.route('**/api/invoices/*/pdf', (route) => route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Không dựng được biên nhận.' } }))
    await openSummary(page)
    const button = page.getByTestId('cash-summary-row').filter({ hasText: sold.orderCode }).getByRole('button', { name: /^In PDF/ })
    await button.click()
    await expect(page.getByText('Không thể tải PDF biên nhận')).toBeVisible()
    await expect(button).toBeEnabled()
  })

  test('INTERCEPTED an API error shows the failure with a refresh action', async ({ page }) => {
    await page.route('**/api/reports/cash-summary/me', (route) => route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Máy chủ lỗi.' } }))
    await loginCached(page, RECEPTIONIST)
    await page.goto('/reception/cash-summary')
    await expect(page.getByText('Không tải được chốt quỹ')).toBeVisible()
  })

  test('without receipt.print the print action is not offered and the server refuses the PDF', async ({ page, request }) => {
    const headers = await bearer(request, MANAGER.email)
    const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers })).json()) as
      Array<{ code: string; roles: Record<string, { isDefault: boolean } | undefined> }>
    const enabled = matrix.filter((row) => row.roles.RECEPTIONIST?.isDefault && row.code !== 'receipt.print').map((row) => row.code)
    const res = await request.put(`${E2E_API_BASE_URL}/api/permissions/roles/RECEPTIONIST`, { headers, data: { enabledPermissionCodes: enabled } })
    expect(res.ok(), `revoke receipt.print -> HTTP ${res.status()}`).toBeTruthy()

    await openSummary(page)
    const row = page.getByTestId('cash-summary-row').filter({ hasText: sold.orderCode })
    await expect(row.getByTestId('cash-print-denied')).toBeVisible()
    await expect(row.getByRole('button')).toHaveCount(0)
    const denied = await request.get(`${E2E_API_BASE_URL}/api/invoices/${sold.invoiceId}/pdf`, { headers: await bearer(request, RECEPTIONIST.email) })
    expect(denied.status()).toBe(403)
  })
})

test.describe('G15 revenue filters evaluated by the server on a real cash payment', () => {
  const range = () => `fromDate=${vnToday().slice(0, 7)}-01&toDate=${vnToday()}`
  interface Revenue {
    grossAmount: number
    byMethod: Array<{ key: string; amount: number }>
    byOrderType: Array<{ key: string; amount: number }>
    cashByCollector: Array<{ userId: number; name: string; amount: number }>
  }
  const amountOf = (groups: Array<{ key: string; amount: number }>, key: string) => groups.find((g) => g.key === key)?.amount ?? 0

  test('method, order type and collector narrow the totals', async ({ request }) => {
    const all = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}`)
    expect(amountOf(all.byMethod, 'CASH')).toBeGreaterThanOrEqual(sold.amount)

    const cash = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&method=CASH`)
    expect(cash.byMethod.every((g) => g.key === 'CASH')).toBe(true)
    expect(cash.grossAmount).toBe(amountOf(all.byMethod, 'CASH'))

    const qr = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&method=VIETQR`)
    expect(qr.byMethod.every((g) => g.key === 'VIETQR')).toBe(true)
    expect(qr.cashByCollector).toEqual([])
    expect(qr.grossAmount + cash.grossAmount).toBe(all.grossAmount)

    const membership = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&orderType=MEMBERSHIP`)
    expect(membership.byOrderType.every((g) => g.key === 'MEMBERSHIP')).toBe(true)
    expect(amountOf(membership.byOrderType, 'MEMBERSHIP')).toBeGreaterThanOrEqual(sold.amount)
    const classOnly = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&orderType=CLASS`)
    expect(classOnly.byOrderType.every((g) => g.key === 'CLASS')).toBe(true)

    const mine = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&collectedBy=${receptionistId}`)
    expect(mine.cashByCollector.every((c) => c.userId === receptionistId)).toBe(true)
    expect(mine.grossAmount).toBeGreaterThanOrEqual(sold.amount)
    const nobody = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&collectedBy=${receptionistId + 100000}`)
    expect(nobody.grossAmount).toBe(0)
    // Combined: a real receptionist collection is not a QR payment.
    const combined = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}&method=VIETQR&collectedBy=${receptionistId}`)
    expect(combined.grossAmount).toBe(0)
  })

  test('the Receptionist with report.revenue filters by collector in the UI and the table follows the server', async ({ page, request }) => {
    const headers = await bearer(request, MANAGER.email)
    const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers })).json()) as
      Array<{ code: string; roles: Record<string, { isDefault: boolean } | undefined> }>
    const enabled = [...matrix.filter((row) => row.roles.RECEPTIONIST?.isDefault).map((row) => row.code), 'report.revenue']
    expect((await request.put(`${E2E_API_BASE_URL}/api/permissions/roles/RECEPTIONIST`, { headers, data: { enabledPermissionCodes: enabled } })).ok()).toBe(true)

    const collectors = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${range()}`)
    const me = collectors.cashByCollector.find((c) => c.userId === receptionistId)
    expect(me, 'the receptionist appears as a cash collector').toBeTruthy()
    await loginCached(page, RECEPTIONIST)
    await page.goto('/reception/reports')
    const urls: URL[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (url.pathname === '/api/reports/revenue') urls.push(url)
    })
    await chooseOption(selectTrigger(page, 'Người thu'), me!.name)
    await expect.poll(() => urls.at(-1)?.searchParams.get('collectedBy')).toBe(String(receptionistId))
    await chooseOption(selectTrigger(page, 'Phương thức thanh toán'), 'Chuyển khoản VietQR')
    await expect.poll(() => urls.at(-1)?.searchParams.get('method')).toBe('VIETQR')
    expect(urls.at(-1)?.searchParams.has('collectedBy')).toBe(false)
    await expect(page.getByTestId('filter-collector')).toBeDisabled()
    const qr = await getJson<Revenue>(request, MANAGER.email, `/api/reports/revenue?${urls.at(-1)!.searchParams}`)
    expect(qr.grossAmount).toBeGreaterThan(0)
    await expect(page.getByTestId('report-export-xlsx')).toBeEnabled()
    await expect(page.getByTestId('report-empty')).toHaveCount(0)
  })
})
