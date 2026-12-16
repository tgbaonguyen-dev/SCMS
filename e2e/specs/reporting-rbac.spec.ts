import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { navEntry, visibleNavLabelsAcrossGroups } from '../helpers/portal-nav.ts'
import { vnToday } from '../helpers/vn-date.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

/**
 * UC39 staff reporting (report.revenue / report.class) through the dynamic permission configuration.
 * Writes data: it changes the RECEPTIONIST and COACH permission rows of the disposable database through the
 * real API, and restores the defaults after every test (also when a test fails).
 *
 * Contract under test (backend ReportsController + ReportService):
 *   classes, attendance -> report.class, Manager | Receptionist | Coach (Coach scoped to own classes)
 *   revenue             -> report.revenue, Manager | Receptionist
 *   members, dashboard  -> Manager only
 */
installWriteGuard()
test.describe.configure({ mode: 'serial' })

type RoleCode = 'COACH' | 'RECEPTIONIST'
const TODAY = vnToday()
const MONTH_START = `${TODAY.slice(0, 7)}-01`
const RANGE = `fromDate=${MONTH_START}&toDate=${TODAY}`

interface MatrixRow {
  code: string
  roles: Record<string, { enabled: boolean; isDefault: boolean } | undefined>
}

async function bearer(request: APIRequestContext, email: string) {
  return { Authorization: `Bearer ${await getApiToken(request, email)}` }
}

/** Sets the role to its defaults plus `extra` permission codes, through the Manager API. */
async function grant(request: APIRequestContext, role: RoleCode, extra: string[]) {
  const headers = await bearer(request, SEEDED_ACCOUNTS.manager.email)
  const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers })).json()) as MatrixRow[]
  const defaults = matrix.filter((row) => row.roles[role]?.isDefault).map((row) => row.code)
  const res = await request.put(`${E2E_API_BASE_URL}/api/permissions/roles/${role}`, {
    headers,
    data: { enabledPermissionCodes: [...new Set([...defaults, ...extra])] },
  })
  expect(res.ok(), `grant ${role} ${extra.join(',')} -> HTTP ${res.status()}`).toBeTruthy()
}

async function resetDefaults(request: APIRequestContext) {
  const headers = await bearer(request, SEEDED_ACCOUNTS.manager.email)
  for (const role of ['COACH', 'RECEPTIONIST'] as const) {
    const res = await request.post(`${E2E_API_BASE_URL}/api/permissions/roles/${role}/reset-defaults`, { headers })
    expect(res.ok(), `reset ${role} -> HTTP ${res.status()}`).toBeTruthy()
  }
}

async function status(request: APIRequestContext, email: string, path: string): Promise<number> {
  return (await request.get(`${E2E_API_BASE_URL}${path}`, { headers: await bearer(request, email) })).status()
}

/** Every request the page sends to a report or lookup endpoint (cash summary is a different feature). */
function trackReportTraffic(page: Page): string[] {
  const seen: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (/^\/api\/(reports\/(?!cash-summary)|sports|courses|classes)/.test(url.pathname)) seen.push(url.pathname)
  })
  return seen
}

async function tabNames(page: Page): Promise<string[]> {
  const tabs = page.getByRole('tablist', { name: 'Nhóm báo cáo' }).getByRole('tab')
  await expect(tabs.first()).toBeVisible()
  return tabs.allInnerTexts()
}

const RECEPTIONIST = SEEDED_ACCOUNTS.receptionist
const COACH = SEEDED_ACCOUNTS.coach
const MANAGER = SEEDED_ACCOUNTS.manager

test.beforeEach(async ({ request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API is not running')
  await resetDefaults(request)
})
test.afterEach(async ({ request }) => {
  await resetDefaults(request)
})

test.describe('UC39 staff reporting access', () => {
  test('Manager keeps every report group, route and endpoint', async ({ page, request }) => {
    const errors = trackPageErrors(page)
    for (const path of ['members', 'classes', 'revenue', 'attendance']) {
      expect(await status(request, MANAGER.email, `/api/reports/${path}?${RANGE}`), path).toBe(200)
    }
    expect(await status(request, MANAGER.email, '/api/reports/dashboard')).toBe(200)
    await loginCached(page, MANAGER)
    await page.goto('/manager/reports')
    expect(await tabNames(page)).toEqual(['Thành viên', 'Lớp học', 'Doanh thu', 'Điểm danh'])
    expect(errors).toEqual([])
  })

  test('with the default permissions neither staff role sees reports; direct URLs are refused without any report request', async ({ page, request }) => {
    for (const [account, own] of [[RECEPTIONIST, '/reception/reports'], [COACH, '/coach/reports']] as const) {
      const traffic = trackReportTraffic(page)
      await loginCached(page, account)
      await page.goto(account.homePath)
      const labels = await visibleNavLabelsAcrossGroups(page)
      expect(labels.filter((l) => /^Báo Cáo/.test(l)), `${account.email} sidebar`).toEqual([])
      traffic.length = 0 // the home page's own requests are not report traffic
      for (const path of [own, '/manager/reports']) {
        await page.goto(path)
        await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible()
      }
      expect(traffic, `${account.email} requests`).toEqual([])
    }
    expect(await status(request, RECEPTIONIST.email, `/api/reports/revenue?${RANGE}`)).toBe(403)
    expect(await status(request, RECEPTIONIST.email, `/api/reports/classes?${RANGE}`)).toBe(403)
    expect(await status(request, COACH.email, `/api/reports/classes?${RANGE}`)).toBe(403)
    expect(await status(request, COACH.email, `/api/reports/attendance?${RANGE}`)).toBe(403)
  })

  test('Receptionist with report.revenue only: revenue tab, no class requests, class endpoints still refused', async ({ page, request }) => {
    await grant(request, 'RECEPTIONIST', ['report.revenue'])
    const traffic = trackReportTraffic(page)
    await loginCached(page, RECEPTIONIST)
    await page.goto('/reception')
    await expect(page.getByRole('button', { name: 'Báo cáo doanh thu & lớp' })).toBeVisible()
    traffic.length = 0
    await (await navEntry(page, 'Thanh Toán', 'Báo Cáo')).click()
    await expect(page).toHaveURL(/\/reception\/reports/)
    expect(await tabNames(page)).toEqual(['Doanh thu'])
    await expect(page.getByTestId('report-filters')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toHaveCount(0)
    // A requested class tab is clamped to the allowed one; the class lookups are never read.
    await page.goto('/reception/reports?tab=classes')
    expect(await tabNames(page)).toEqual(['Doanh thu'])
    expect(traffic.length).toBeGreaterThan(0)
    expect([...new Set(traffic)]).toEqual(['/api/reports/revenue'])

    expect(await status(request, RECEPTIONIST.email, `/api/reports/revenue?${RANGE}`)).toBe(200)
    expect(await status(request, RECEPTIONIST.email, `/api/reports/classes?${RANGE}`)).toBe(403)
    expect(await status(request, RECEPTIONIST.email, `/api/reports/attendance?${RANGE}`)).toBe(403)
    expect(await status(request, RECEPTIONIST.email, `/api/reports/classes/export?format=xlsx&${RANGE}`)).toBe(403)
    expect(await status(request, RECEPTIONIST.email, `/api/reports/members?${RANGE}`)).toBe(403)
    expect(await status(request, RECEPTIONIST.email, '/api/reports/dashboard')).toBe(403)
    await page.goto('/manager/reports')
    await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible()
  })

  test('Receptionist with report.class only: class and attendance tabs over every class, no revenue request', async ({ page, request }) => {
    await grant(request, 'RECEPTIONIST', ['report.class'])
    const traffic = trackReportTraffic(page)
    await loginCached(page, RECEPTIONIST)
    await page.goto('/reception/reports')
    expect(await tabNames(page)).toEqual(['Lớp học', 'Điểm danh'])
    await expect(page.getByTestId('filter-coach')).toBeVisible()
    await expect(page.getByTestId('report-loading')).toHaveCount(0)
    expect(traffic.filter((p) => p === '/api/reports/revenue')).toEqual([])

    const manager = (await (await request.get(`${E2E_API_BASE_URL}/api/reports/classes?${RANGE}`,
      { headers: await bearer(request, MANAGER.email) })).json()) as { classes: unknown[] }
    const desk = (await (await request.get(`${E2E_API_BASE_URL}/api/reports/classes?${RANGE}`,
      { headers: await bearer(request, RECEPTIONIST.email) })).json()) as { classes: unknown[] }
    expect(desk.classes.length, 'a receptionist sees the same center-wide class set').toBe(manager.classes.length)
    await expect(page.getByTestId('report-class-row')).toHaveCount(Math.min(5, desk.classes.length))
    expect(await status(request, RECEPTIONIST.email, `/api/reports/revenue?${RANGE}`)).toBe(403)
    expect(await status(request, RECEPTIONIST.email, `/api/reports/revenue/export?format=pdf&${RANGE}`)).toBe(403)
  })

  test('Receptionist with both permissions gets revenue, classes and attendance but never members', async ({ page, request }) => {
    await grant(request, 'RECEPTIONIST', ['report.revenue', 'report.class'])
    await loginCached(page, RECEPTIONIST)
    await page.goto('/reception/reports')
    expect(await tabNames(page)).toEqual(['Lớp học', 'Doanh thu', 'Điểm danh'])
    await page.getByRole('tablist', { name: 'Nhóm báo cáo' }).getByRole('tab', { name: 'Doanh thu', exact: true }).click()
    await expect(page.getByTestId('filter-collector')).toBeVisible()
    expect(await status(request, RECEPTIONIST.email, `/api/reports/members?${RANGE}`)).toBe(403)
  })

  test('Coach with report.class: own class and attendance reports, no coach filter, no revenue or members', async ({ page, request }) => {
    await grant(request, 'COACH', ['report.class'])
    const errors = trackPageErrors(page)
    const traffic = trackReportTraffic(page)
    await loginCached(page, COACH)
    await page.goto('/coach')
    await expect(page.getByRole('button', { name: 'Báo cáo lớp' })).toBeVisible()
    traffic.length = 0
    await (await navEntry(page, 'Huấn Luyện', 'Báo Cáo Lớp')).click()
    await expect(page).toHaveURL(/\/coach\/reports/)
    expect(await tabNames(page)).toEqual(['Lớp học', 'Điểm danh'])
    await expect(page.getByTestId('filter-sport')).toBeVisible()
    await expect(page.getByTestId('filter-coach')).toHaveCount(0)
    await expect(page.getByTestId('report-loading')).toHaveCount(0)
    expect(traffic.some((p) => p === '/api/reports/revenue' || p === '/api/reports/members')).toBe(false)

    // A manager-only or finance route is not reachable through the staff route either.
    await page.goto('/manager/reports')
    await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible()
    await page.goto('/coach/reports?tab=revenue')
    expect(await tabNames(page)).toEqual(['Lớp học', 'Điểm danh'])

    expect(await status(request, COACH.email, `/api/reports/classes?${RANGE}`)).toBe(200)
    expect(await status(request, COACH.email, `/api/reports/revenue?${RANGE}`)).toBe(403)
    expect(await status(request, COACH.email, `/api/reports/members?${RANGE}`)).toBe(403)
    expect(await status(request, COACH.email, `/api/reports/revenue/export?format=xlsx&${RANGE}`)).toBe(403)
    expect(errors).toEqual([])
  })

  test('revoking the permission removes the route again', async ({ page, request }) => {
    await grant(request, 'COACH', ['report.class'])
    await loginCached(page, COACH)
    await page.goto('/coach/reports')
    expect(await tabNames(page)).toEqual(['Lớp học', 'Điểm danh'])
    await resetDefaults(request)
    await page.goto('/coach/reports')
    await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible()
    expect(await status(request, COACH.email, `/api/reports/classes?${RANGE}`)).toBe(403)
  })
})
