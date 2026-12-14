import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type APIRequestContext } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { listOptionNames, selectTrigger } from '../../helpers/base-ui-select.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { addDays, vnToday } from '../../helpers/vn-date.ts'

/**
 * UC39 for the Coach (permission report.class), on the disposable stack with the fixture classes:
 * the server scopes the class and attendance reports to the Coach's own classes whatever the request
 * says, the portal route exposes only those two groups, and the export carries the same scope.
 */
const COACH = SEEDED_ACCOUNTS.coach
const MANAGER = SEEDED_ACCOUNTS.manager
const TODAY = vnToday()
// Wide enough to hold every fixture class (anchored to today) and still within the 366-day limit.
const WIDE = `fromDate=${addDays(TODAY, -200)}&toDate=${addDays(TODAY, 150)}`

test.describe.configure({ mode: 'serial', timeout: 180_000 })

interface ClassesReport {
  classes: Array<{ classId: number; name: string; coachName: string | null }>
}

async function bearer(request: APIRequestContext, email: string) {
  return { Authorization: `Bearer ${await getApiToken(request, email)}` }
}

async function getJson<T>(request: APIRequestContext, email: string, path: string): Promise<T> {
  const res = await request.get(`${E2E_API_BASE_URL}${path}`, { headers: await bearer(request, email) })
  expect(res.ok(), `${path} -> HTTP ${res.status()}`).toBeTruthy()
  return (await res.json()) as T
}

test.beforeEach(async ({ request }) => {
  const headers = await bearer(request, MANAGER.email)
  const matrix = (await (await request.get(`${E2E_API_BASE_URL}/api/permissions/matrix`, { headers })).json()) as
    Array<{ code: string; roles: Record<string, { isDefault: boolean } | undefined> }>
  const enabled = [...matrix.filter((row) => row.roles.COACH?.isDefault).map((row) => row.code), 'report.class']
  const res = await request.put(`${E2E_API_BASE_URL}/api/permissions/roles/COACH`, { headers, data: { enabledPermissionCodes: enabled } })
  expect(res.ok(), `grant report.class -> HTTP ${res.status()}`).toBeTruthy()
})

test.afterEach(async ({ request }) => {
  await request.post(`${E2E_API_BASE_URL}/api/permissions/roles/COACH/reset-defaults`, { headers: await bearer(request, MANAGER.email) })
})

test.describe('UC39 Coach reports are scoped to the Coach', () => {
  test('the class report holds only the Coach classes, whatever coachId is requested', async ({ request }) => {
    const center = await getJson<ClassesReport>(request, MANAGER.email, `/api/reports/classes?${WIDE}`)
    expect(center.classes.some((c) => c.classId === FX.classId), 'Manager sees the fixture class').toBe(true)
    expect(center.classes.some((c) => c.classId === FX.foreignClassId), 'Manager sees the other Coach class').toBe(true)

    const own = await getJson<ClassesReport>(request, COACH.email, `/api/reports/classes?${WIDE}`)
    expect(own.classes.length).toBeGreaterThan(0)
    expect(own.classes.some((c) => c.classId === FX.classId)).toBe(true)
    expect(own.classes.some((c) => c.classId === FX.foreignClassId)).toBe(false)
    expect(own.classes.every((c) => c.coachName === FX.coach.name)).toBe(true)

    // Asking for the other Coach does not widen or switch the scope.
    const spoofed = await getJson<ClassesReport>(request, COACH.email, `/api/reports/classes?${WIDE}&coachId=${FX.otherCoach.id}`)
    expect(spoofed.classes.map((c) => c.classId)).toEqual(own.classes.map((c) => c.classId))

    const attendance = await getJson<{ classes: Array<{ classId: number }> }>(
      request, COACH.email, `/api/reports/attendance?${WIDE}&classId=${FX.foreignClassId}`)
    expect(attendance.classes).toEqual([])
    const attendanceAll = await getJson<{ classes: Array<{ classId: number }> }>(request, COACH.email, `/api/reports/attendance?${WIDE}&coachId=${FX.otherCoach.id}`)
    expect(attendanceAll.classes.some((c) => c.classId === FX.foreignClassId)).toBe(false)
  })

  test('the Coach portal route shows the own classes, offers only own classes as filters, and exports the same scope', async ({ page, request }) => {
    const errors = trackPageErrors(page)
    const foreign = await getJson<{ name: string }>(request, MANAGER.email, `/api/classes/${FX.foreignClassId}`)
    await loginCached(page, COACH)
    await page.goto('/coach/reports')
    await expect(page.getByTestId('report-class-row').first()).toBeVisible()
    await expect(page.getByTestId('report-class-row').filter({ hasText: FX.className })).toHaveCount(1)
    await expect(page.getByTestId('report-class-row').filter({ hasText: foreign.name })).toHaveCount(0)
    await expect(page.getByTestId('filter-coach')).toHaveCount(0)
    // Every row names the signed-in Coach.
    const rows = page.getByTestId('report-class-row')
    for (let i = 0; i < await rows.count(); i += 1) await expect(rows.nth(i)).toContainText(FX.coach.name)

    // Attendance tab: the class filter lists own classes only.
    await page.getByRole('tab', { name: 'Điểm danh', exact: true }).click()
    const classOptions = await listOptionNames(selectTrigger(page, 'Lớp', { exact: true }))
    expect(classOptions).toContain(FX.className)
    expect(classOptions).not.toContain(foreign.name)

    await page.getByRole('tab', { name: 'Lớp học', exact: true }).click()
    await expect(page.getByTestId('report-class-row').first()).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByTestId('report-export-xlsx').click()
    const file = await download
    const path = join(mkdtempSync(join(tmpdir(), 'scms-coach-report-')), 'report.xlsx')
    const chunks: Buffer[] = []
    for await (const chunk of (await file.createReadStream())!) chunks.push(Buffer.from(chunk as Buffer))
    writeFileSync(path, Buffer.concat(chunks))
    const text = execFileSync('unzip', ['-p', path, 'xl/sharedStrings.xml'], { encoding: 'utf8' })
    expect(text).toContain(FX.className)
    expect(text).not.toContain(foreign.name)
    expect(errors).toEqual([])
  })
})
