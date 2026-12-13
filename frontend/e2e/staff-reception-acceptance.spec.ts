import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from './helpers/auth.ts'
import { installWriteGuard } from './helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of scripts/e2e-scms78.mjs (see helpers/write-guard.ts).
installWriteGuard()

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
] as const

async function expectNoHorizontalOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

test.describe('G04 permission matrix layout', () => {
  for (const viewport of VIEWPORTS) {
    test(`does not scroll the page sideways at ${viewport.width}px`, async ({ page, request }) => {
      test.skip(!(await isBackendReady(request)), 'Backend API is not running')
      await page.setViewportSize(viewport)
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/manager/permissions')
      await expect(page.getByRole('region', { name: 'Ma trận phân quyền' })).toBeVisible()
      await expect(page.getByRole('switch').first()).toBeVisible()
      await expectNoHorizontalOverflow(page)
    })
  }
})

test('G03 locking a Coach who still teaches lists the sessions and links to the Coach change', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API is not running')
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/staff')
  const row = page.locator('tr', { hasText: SEEDED_ACCOUNTS.coach.email })
  await row.getByRole('button', { name: 'Khóa' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/Lý do khóa/).fill('Kiểm tra cảnh báo buổi dạy')
  await dialog.getByRole('button', { name: 'Xác nhận' }).click()
  await expect(dialog.getByText(/còn \d+ buổi chưa diễn ra/)).toBeVisible()
  const list = dialog.getByRole('region', { name: 'Buổi dạy chưa diễn ra' })
  await expect(list.getByRole('listitem').first()).toBeVisible()
  await expect(list.getByRole('link', { name: /Đổi Huấn luyện viên lớp/ }).first()).toHaveAttribute('href', /\/manager\/classes\/\d+$/)
  await expect(list.getByRole('link', { name: /dạy thay/ })).toHaveAttribute('href', '/manager/schedule')
  // The Coach must stay unlocked: the server refused.
  await dialog.getByRole('button', { name: 'Hủy' }).click()
  await expect(row.getByText('Hoạt động')).toBeVisible()
})

async function openCounterMember(page: Page, query: string) {
  await page.goto('/reception/counter')
  await page.getByLabel(/Tên, mã học viên/).fill(query)
  await page.getByLabel(/Tên, mã học viên/).press('Enter')
  await page.getByRole('button', { name: new RegExp(query.replace(/[.]/g, '\\.')) }).click()
}

test.describe('R02 desk member actions', () => {
  test('reception sees class and check-in cards and can change the email on the member behalf', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const errors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    await openCounterMember(page, SEEDED_ACCOUNTS.member.email)
    await expect(page.getByRole('region', { name: 'Lớp đang học' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Thống kê check-in' }).getByText('Tổng lượt vào')).toBeVisible()
    await page.getByRole('button', { name: 'Đổi Email hộ' }).click()
    await expect(page.getByRole('dialog').getByLabel('Email mới')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click()
    expect(errors).toEqual([])
  })

  for (const viewport of VIEWPORTS) {
    test(`manager gets edit and lock actions without overflow at ${viewport.width}px`, async ({ page, request }) => {
      test.skip(!(await isBackendReady(request)), 'Backend API is not running')
      await page.setViewportSize(viewport)
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await openCounterMember(page, SEEDED_ACCOUNTS.member.email)
      await expect(page.getByRole('button', { name: 'Khóa tài khoản' })).toBeVisible()
      await page.getByRole('button', { name: 'Sửa hồ sơ' }).click()
      await expect(page.getByRole('dialog').getByRole('button', { name: /Lưu/ }).first()).toBeVisible()
      await page.getByRole('dialog').getByRole('button', { name: 'Đóng hộp thoại' }).click()
      await expect(page.getByRole('list', { name: 'Gói thành viên đang bán' })).toBeVisible()
      await expectNoHorizontalOverflow(page)
    })
  }
})

async function registerDeskMember(request: APIRequestContext, email: string) {
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const res = await request.post(`${E2E_API_BASE_URL}/api/members/register-on-behalf`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { fullName: 'Khách Quầy Kiểm Thử', email, gender: 'OTHER', dateOfBirth: '1995-05-05', phone: '0912345678' },
  })
  expect(res.status()).toBe(201)
}

test.describe('R04 cash plan sale', () => {
  test('sells a plan for cash in three clicks with the preview before the confirmation', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const errors = trackPageErrors(page)
    const email = `desk.cash.${Date.now()}@kinetra.local`
    await registerDeskMember(request, email)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/reception/counter')
    // Typing and Enter are not clicks; the acceptance criterion counts pointer actions from the member lookup on.
    await page.getByLabel(/Tên, mã học viên/).fill(email)
    await page.getByLabel(/Tên, mã học viên/).press('Enter')
    let clicks = 0
    await page.getByRole('button', { name: new RegExp(email.replace(/\./g, '\\.')) }).click(); clicks++
    const preview = page.waitForResponse(res => res.url().endsWith('/api/memberships/preview') && res.request().method() === 'POST')
    await page.getByRole('list', { name: 'Gói thành viên đang bán' }).getByRole('button', { name: 'Thu tiền mặt', exact: true }).first().click(); clicks++
    expect((await preview).status()).toBe(200)
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Ngày hết hạn mới')).toBeVisible()
    await expect(dialog.getByText('Ngày bắt đầu')).toBeVisible()
    const collected = page.waitForResponse(res => /\/api\/orders\/\d+\/cash$/.test(res.url()) && res.request().method() === 'POST')
    await dialog.getByRole('button', { name: 'XÁC NHẬN THU TIỀN MẶT' }).click(); clicks++
    expect((await collected).ok()).toBe(true)
    await expect(dialog.getByText(/Đã thu tiền mặt & phát hành biên nhận/)).toBeVisible()
    expect(clicks).toBeLessThanOrEqual(3)
    expect(errors).toEqual([])
  })

  test('shows the 180-day ceiling warning and refuses the sale', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.route('**/api/memberships/preview', route => route.fulfill({ json: {
      startDate: '2027-01-01', endDate: '2027-07-01', price: 500000, totalRemainingDays: 210, exceeds180DayCap: true,
    } }))
    await openCounterMember(page, SEEDED_ACCOUNTS.member.email)
    await page.getByRole('list', { name: 'Gói thành viên đang bán' }).getByRole('button', { name: 'Thu tiền mặt', exact: true }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText(/Bạn chỉ có thể mua thêm tối đa \d+ ngày/).first()).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'XÁC NHẬN THU TIỀN MẶT' })).toBeDisabled()
    await expect(page.getByText(/BR-\d+/)).toHaveCount(0)
  })

  for (const viewport of VIEWPORTS.slice(0, 2)) {
    test(`cash dialog fits at ${viewport.width}px`, async ({ page, request }) => {
      test.skip(!(await isBackendReady(request)), 'Backend API is not running')
      await page.setViewportSize(viewport)
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await page.route('**/api/memberships/preview', route => route.fulfill({ json: {
        startDate: '2027-01-01', endDate: '2027-02-01', price: 500000, totalRemainingDays: 30, exceeds180DayCap: false,
      } }))
      await openCounterMember(page, SEEDED_ACCOUNTS.member.email)
      await page.getByRole('list', { name: 'Gói thành viên đang bán' }).getByRole('button', { name: 'Thu tiền mặt', exact: true }).first().click()
      await expect(page.getByRole('dialog').getByRole('button', { name: 'XÁC NHẬN THU TIỀN MẶT' })).toBeVisible()
      await expectNoHorizontalOverflow(page)
    })
  }
})
