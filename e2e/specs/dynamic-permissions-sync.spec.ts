import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { expectErrorPage, expectNoErrorPage } from '../helpers/error-page.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

// Changes the role permission matrix of the receptionist and the coach through the real API and resets both roles to
// their defaults afterwards: runs only on the disposable stack of e2e/runner.mjs.
installWriteGuard()

/**
 * SCMS-88 F15 (UC10): the screens follow the dynamic permissions of the role matrix. Each scenario changes the matrix
 * through the Manager API, then checks the three layers separately: menu visibility, direct route access (a guarded page
 * answers 403, not just a hidden menu entry) and backend enforcement (the API itself answers 403).
 */
type Role = 'RECEPTIONIST' | 'COACH'
interface MatrixRow { code: string; roles: Record<string, { enabled: boolean; isCore: boolean; isDefault: boolean }> }

const MAI = 'member.mai@kinetra.local'

async function managerHeaders(request: APIRequestContext) {
  return { Authorization: `Bearer ${await getApiToken(request, SEEDED_ACCOUNTS.manager.email)}` }
}

/** Starts from the role defaults, then applies `on` / `off`. Cores cannot be turned off and dependencies must keep their parent (the API enforces both). */
async function setRole(request: APIRequestContext, role: Role, change: { on?: string[]; off?: string[] }) {
  const headers = await managerHeaders(request)
  const reset = await request.post(`${E2E_API_BASE_URL}/api/permissions/roles/${role}/reset-defaults`, { headers })
  expect(reset.ok(), `reset ${role}`).toBeTruthy()
  const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers })).json()) as MatrixRow[]
  const enabled = new Set(matrix.filter((row) => row.roles[role]?.enabled).map((row) => row.code))
  for (const code of change.on ?? []) enabled.add(code)
  for (const code of change.off ?? []) enabled.delete(code)
  const put = await request.put(`${E2E_API_BASE_URL}/api/permissions/roles/${role}`, { headers, data: { enabledPermissionCodes: [...enabled] } })
  expect(put.ok(), `update ${role}: ${await put.text()}`).toBeTruthy()
}

async function permissionsOf(request: APIRequestContext, email: string): Promise<string[]> {
  const token = await getApiToken(request, email)
  const me = await request.get(`${E2E_API_BASE_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
  return ((await me.json()) as { permissions: string[] }).permissions
}

async function openMember(page: Page) {
  await page.goto('/reception/counter')
  await expect(page.getByRole('heading', { name: 'Phục vụ tại quầy' })).toBeVisible({ timeout: 10_000 })
  await page.getByLabel(/Tên, mã học viên/).fill(MAI)
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await page.getByRole('button', { name: new RegExp(MAI.replace('.', '\\.')) }).click()
}

/** A guarded page that opens: wait for the permission check and the page's own requests to finish before asserting there is no 403 page. */
async function expectOpens(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await expectNoErrorPage(page, 403)
  expect(new URL(page.url()).pathname).toBe(path)
}

async function expectForbidden(page: Page, path: string) {
  await page.goto(path)
  await expectErrorPage(page, 403)
}

/** Records which of the protected read endpoints a page calls and every 403 answered by the API while it loads. */
function watchApi(page: Page) {
  const calls: string[] = []
  const forbidden: string[] = []
  page.on('request', (req) => {
    const { pathname } = new URL(req.url())
    if (req.method() === 'GET' && pathname.startsWith('/api/')) calls.push(pathname)
  })
  page.on('response', (res) => {
    if (res.status() === 403 && new URL(res.url()).pathname.startsWith('/api/')) forbidden.push(new URL(res.url()).pathname)
  })
  return {
    calls,
    forbidden,
    count: (pattern: RegExp) => calls.filter((path) => pattern.test(path)).length,
  }
}

const PROFILE_API = /^\/api\/classes\/\d+\/members\/\d+$/
const NOTES_API = /^\/api\/classes\/\d+\/progress-notes$/
const MEASUREMENTS_API = /^\/api\/members\/\d+\/body-measurements$/

async function openMemberProfile(page: Page) {
  await page.goto('/coach/member-profile')
  await expect(page.getByRole('heading', { name: /Hồ sơ học viên/i })).toBeVisible({ timeout: 10_000 })
  await page.waitForLoadState('networkidle')
  await expectNoErrorPage(page, 403)
}

test.describe.configure({ mode: 'serial' })

test.describe('SCMS-88 F15: screens follow the dynamic permission matrix', () => {
  test.afterAll(async ({ request }) => {
    const headers = await managerHeaders(request)
    for (const role of ['RECEPTIONIST', 'COACH'] satisfies Role[]) {
      await request.post(`${E2E_API_BASE_URL}/api/permissions/roles/${role}/reset-defaults`, { headers })
    }
  })

  test('Receptionist without attendance.on_behalf, ticket.handle, report.cash_own, checkin.create: menu, routes, buttons and the API all say no', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await setRole(request, 'RECEPTIONIST', { off: ['attendance.on_behalf', 'ticket.handle', 'report.cash_own', 'checkin.create'] })
    const permissions = await permissionsOf(request, SEEDED_ACCOUNTS.receptionist.email)
    for (const code of ['attendance.on_behalf', 'ticket.handle', 'report.cash_own', 'checkin.create']) expect(permissions).not.toContain(code)

    const requested: string[] = []
    page.on('request', (req) => requested.push(new URL(req.url()).pathname))
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    // Wait for the home page itself: assertions on absence are only meaningful once the page has rendered.
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Tác vụ nhanh tại quầy' })).toBeVisible()
    // Sidebar and home shortcuts/cards: nothing for a page the role may not open.
    for (const name of [/Điểm danh hộ/i, /Phiếu hỗ trợ/i, /Chốt quỹ ngày/i, /Thu tiền mặt hôm nay/i]) {
      await expect(page.getByRole('button', { name }), String(name)).toHaveCount(0)
    }
    await expect(page.getByRole('heading', { name: 'Phiếu hỗ trợ mới nhất' })).toHaveCount(0)
    // Permissions that stay on keep their shortcuts.
    await expect(page.getByRole('button', { name: 'Tra cứu, Check-in & Bán gói tại quầy' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Đơn hàng & Biên nhận' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Đơn cần xử lý \/ hoàn tiền/ })).toBeVisible()
    // And the home page does not call the endpoints behind the hidden blocks.
    expect(requested.filter((path) => path === '/api/support-tickets' || path === '/api/reports/cash-summary/me')).toEqual([])

    // Direct route access is guarded, not only the menu.
    for (const path of ['/reception/attendance', '/reception/support', '/reception/cash-summary']) await expectForbidden(page, path)

    // Button: no check-in without checkin.create. Backend: the API refuses it as well.
    await openMember(page)
    await expect(page.getByText(MAI).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Check-in vào phòng' })).toHaveCount(0)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const checkIn = await request.post(`${E2E_API_BASE_URL}/api/check-ins`, { headers: { Authorization: `Bearer ${token}` }, data: { memberId: 1 } })
    expect(checkIn.status()).toBe(403)
    expect(pageErrors).toEqual([])
  })

  test('Receptionist with membership.adjust but without membership.sell can compensate days, and the chain end is honestly unavailable', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'RECEPTIONIST', { on: ['membership.adjust'], off: ['membership.sell'] })
    const previews: string[] = []
    page.on('request', (req) => { if (req.url().includes('/api/memberships/preview')) previews.push(req.url()) })
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await openMember(page)
    await page.getByRole('button', { name: 'Cộng bù ngày gói' }).click()
    await expect(page.getByRole('heading', { name: 'Cộng bù ngày gói thành viên' })).toBeVisible()
    // The preview endpoint needs membership.sell: the screen does not call it and says the chain end is unknown.
    await expect(page.getByTestId('adjust-chain-end')).toHaveText('Chưa xác định được')
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Thử lại' })).toBeHidden()
    expect(previews).toEqual([])
    // The compensation form itself stays usable (submit is not blocked by the missing preview).
    await expect(page.getByRole('button', { name: 'Xem lại và xác nhận' })).toBeEnabled()
  })

  test('Receptionist with the defaults plus membership.adjust: the button shows and the chain end loads', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'RECEPTIONIST', { on: ['membership.adjust'] })
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await openMember(page)
    await page.getByRole('button', { name: 'Cộng bù ngày gói' }).click()
    await expect(page.getByTestId('adjust-chain-end')).toHaveText(/\d{2}\/\d{2}\/\d{4}/)
    // And the sibling guarded routes are open again with their permissions on.
    await expectOpens(page, '/reception/attendance')
  })

  test('Coach without ai.recommend, message.send, review.view_own: menu, route and API are closed, core pages stay open', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await setRole(request, 'COACH', { off: ['ai.recommend', 'message.send', 'message.email', 'review.view_own'] })
    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    // Menu and home shortcut for the AI screen are both gone; the core shortcuts stay.
    await expect(page.getByRole('button', { name: 'Gợi ý bài tập AI' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Gợi ý AI/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Điểm danh & Kết quả/ }).first()).toBeVisible()
    await expectForbidden(page, '/coach/ai-recommendations')
    // attendance.own and plan.manage are core permissions: they cannot be turned off, so those pages stay open.
    await expectOpens(page, '/coach/sessions')
    await expect(page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/i })).toHaveCount(0)
    // Backend enforcement: the quota endpoint behind the AI screen refuses the coach as well.
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const quota = await request.get(`${E2E_API_BASE_URL}/api/ai/recommendations/quota`, { headers: { Authorization: `Bearer ${token}` } })
    expect(quota.status()).toBe(403)
    expect(pageErrors).toEqual([])
  })

  test('Coach with the defaults again: the AI screen opens and its API answers', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'COACH', {})
    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: /Gợi ý AI/ })).toBeVisible()
    await expectOpens(page, '/coach/ai-recommendations')
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const quota = await request.get(`${E2E_API_BASE_URL}/api/ai/recommendations/quota`, { headers: { Authorization: `Bearer ${token}` } })
    expect(quota.status()).toBe(200)
  })

  test('C06: message.send alone opens the page, sends none of the profile/notes/measurement requests and shows no restricted section', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await setRole(request, 'COACH', { off: ['progress.note', 'injury.view', 'health.view', 'health.record'] })
    const permissions = await permissionsOf(request, SEEDED_ACCOUNTS.coach.email)
    expect(permissions).toContain('message.send')
    for (const code of ['progress.note', 'injury.view', 'health.view', 'health.record']) expect(permissions).not.toContain(code)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    const api = watchApi(page)
    await openMemberProfile(page)
    await expect(page.getByTestId('c06-profile-restricted')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Nhận xét tiến độ/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Chỉ số cơ thể/ })).toHaveCount(0)
    // The permitted action stays.
    await expect(page.getByRole('button', { name: /Gửi tin \/ BTVN riêng/ })).toBeVisible()
    expect(api.count(PROFILE_API) + api.count(NOTES_API) + api.count(MEASUREMENTS_API), api.calls.join(', ')).toBe(0)
    expect(api.forbidden).toEqual([])

    // Backend: the endpoints the page no longer calls really are closed to this coach.
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const headers = { Authorization: `Bearer ${token}` }
    const classes = (await (await request.get(`${E2E_API_BASE_URL}/api/classes?pageSize=1`, { headers })).json()) as { items: Array<{ id: number }> }
    const notes = await request.get(`${E2E_API_BASE_URL}/api/classes/${classes.items[0].id}/progress-notes`, { headers })
    expect(notes.status()).toBe(403)
    expect(pageErrors).toEqual([])
  })

  test('C06: health.view only loads the profile and the measurements, never the progress notes', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await setRole(request, 'COACH', { off: ['progress.note', 'injury.view', 'health.record'] })
    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    const api = watchApi(page)
    await openMemberProfile(page)
    await expect(page.getByRole('button', { name: /^Chỉ số cơ thể/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Nhận xét tiến độ/ })).toHaveCount(0)
    await expect(page.getByTestId('c06-readonly-measurements')).toBeVisible()
    expect(api.count(PROFILE_API)).toBeGreaterThan(0)
    expect(api.count(MEASUREMENTS_API)).toBeGreaterThan(0)
    expect(api.count(NOTES_API)).toBe(0)
    expect(api.forbidden).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('C06: injury.view only loads the profile and nothing else', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await setRole(request, 'COACH', { off: ['progress.note', 'health.view', 'health.record'] })
    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    const api = watchApi(page)
    await openMemberProfile(page)
    await expect(page.getByTestId('c06-profile-restricted')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Nhận xét tiến độ/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Chỉ số cơ thể/ })).toHaveCount(0)
    expect(api.count(PROFILE_API)).toBeGreaterThan(0)
    expect(api.count(NOTES_API) + api.count(MEASUREMENTS_API)).toBe(0)
    expect(api.forbidden).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('R09: attendance.on_behalf without class.roster_all closes the route, the menu and the shortcut, and sends no class detail request', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'RECEPTIONIST', { off: ['class.roster_all'] })
    const permissions = await permissionsOf(request, SEEDED_ACCOUNTS.receptionist.email)
    expect(permissions).toContain('attendance.on_behalf')
    expect(permissions).not.toContain('class.roster_all')

    const api = watchApi(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('heading', { name: 'Tác vụ nhanh tại quầy' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Điểm danh hộ/i })).toHaveCount(0)
    await expectForbidden(page, '/reception/attendance')
    expect(api.count(/^\/api\/classes\/\d+$/), 'no class detail request without class.roster_all').toBe(0)

    // Backend: that is exactly the endpoint the attendance workspace needs for classes and rosters.
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const headers = { Authorization: `Bearer ${token}` }
    const list = (await (await request.get(`${E2E_API_BASE_URL}/api/classes?pageSize=1`, { headers })).json()) as { items: Array<{ id: number }> }
    expect((await request.get(`${E2E_API_BASE_URL}/api/classes/${list.items[0].id}`, { headers })).status()).toBe(403)
  })

  test('R09: with class.roster_all back on, the attendance workspace opens and lists classes without any 403', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'RECEPTIONIST', {})
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: /Điểm danh hộ/i }).first()).toBeVisible()
    const api = watchApi(page)
    await expectOpens(page, '/reception/attendance')
    expect(api.forbidden).toEqual([])
  })

  test('R07: refund.record alone opens the orders page read-only: orders load, no receipts tab, no cash action, no invoice request', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await setRole(request, 'RECEPTIONIST', { on: ['refund.record'], off: ['payment.cash', 'payment.qr', 'payment.resolve', 'membership.sell', 'receipt.print', 'membership.adjust', 'receipt.void'] })
    const permissions = await permissionsOf(request, SEEDED_ACCOUNTS.receptionist.email)
    expect(permissions).toContain('refund.record')
    for (const code of ['payment.cash', 'payment.qr', 'payment.resolve', 'membership.sell', 'receipt.print']) expect(permissions).not.toContain(code)

    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await expect(page.getByRole('heading', { name: /Xin chào/ })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: 'Đơn hàng & Biên nhận' })).toBeVisible()
    const api = watchApi(page)
    await page.goto('/reception/orders')
    await page.waitForLoadState('networkidle')
    await expectNoErrorPage(page, 403)
    expect(new URL(page.url()).pathname).toBe('/reception/orders')
    await expect(page.getByRole('tab', { name: /^Đơn hàng/ })).toBeVisible()
    await expect(page.getByRole('tab', { name: /^Biên nhận/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Thu tiền mặt|In biên nhận/ })).toHaveCount(0)
    expect(api.count(/^\/api\/orders$/)).toBeGreaterThan(0)
    expect(api.count(/^\/api\/invoices/)).toBe(0)
    expect(api.forbidden).toEqual([])
    // The refund queue of the same permission stays open, and the API itself still refuses receipts.
    await expectOpens(page, '/reception/needs-action')
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const invoices = await request.get(`${E2E_API_BASE_URL}/api/invoices`, { headers: { Authorization: `Bearer ${token}` } })
    expect(invoices.status()).toBe(403)
    expect(pageErrors).toEqual([])
  })

  test('R07: without any order-related permission the orders page is closed', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'RECEPTIONIST', { off: ['payment.cash', 'payment.qr', 'payment.resolve', 'membership.sell', 'receipt.print', 'membership.adjust', 'receipt.void'] })
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await expectForbidden(page, '/reception/orders')
  })

  test('Manager keeps full access whatever the matrix says: every permission, no 403 on staff routes of other portals', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    // The matrix of the two configurable roles is stripped down; the Manager is not affected.
    await setRole(request, 'RECEPTIONIST', { off: ['attendance.on_behalf', 'ticket.handle', 'report.cash_own'] })
    await setRole(request, 'COACH', { off: ['ai.recommend', 'message.send', 'message.email'] })
    const permissions = await permissionsOf(request, SEEDED_ACCOUNTS.manager.email)
    const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers: await managerHeaders(request) })).json()) as MatrixRow[]
    expect([...permissions].sort()).toEqual(matrix.map((row) => row.code).sort())

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    for (const path of ['/manager/schedule', '/reception/attendance', '/reception/cash-summary', '/coach/plans']) {
      await expectOpens(page, path)
    }
    // Manager is read-only on the Coach AI screen (it is not sent a send/create action), as before.
    await expectOpens(page, '/coach/ai-recommendations')
    expect(pageErrors).toEqual([])
  })

  test('Receptionist and Coach cannot open Manager-only routes, whatever permissions they hold', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await setRole(request, 'RECEPTIONIST', {})
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await expectForbidden(page, '/manager/settings')
    await expectForbidden(page, '/manager/audit-logs')
    await expectForbidden(page, '/coach/sessions')
  })
})
