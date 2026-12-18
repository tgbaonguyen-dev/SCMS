import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { chooseOption, expectSelectedText, selectTrigger } from '../helpers/base-ui-select.ts'
import { datePickerTrigger, pickDate } from '../helpers/date-picker.ts'
import { vnToday } from '../helpers/vn-date.ts'

/**
 * G15 / UC39 report data mapping, server-side filters, export parity and the empty / error / stale states
 * (Manager portal, shared ReportsWorkspace). Real backend wherever data exists in the seed; INTERCEPTED where a
 * deterministic shape is needed (marked in the test title). No test mutates data: every route.fulfill only
 * answers GET report calls.
 */

const TODAY = vnToday()
const MONTH_START = `${TODAY.slice(0, 7)}-01`

interface ClassRow {
  classId: number
  name: string
  status: string
  sportName: string | null
  coachName: string | null
}
interface ClassesReport {
  classes: ClassRow[]
}
interface ClassListItem {
  id: number
  sportId: number
  sportName: string
  courseId: number
  courseName: string
  coachId: number
  coachName: string
}

async function managerGet<T>(request: APIRequestContext, path: string): Promise<T> {
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const res = await request.get(`${E2E_API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  expect(res.ok(), `${path} -> HTTP ${res.status()}`).toBeTruthy()
  return (await res.json()) as T
}

/** A class that is inside the report range (so its filters yield rows), with the ids the filters send. */
async function reportedSample(request: APIRequestContext): Promise<ClassListItem> {
  const report = await managerGet<ClassesReport>(
    request, `/api/reports/classes?fromDate=${MONTH_START}&toDate=${TODAY}`)
  const list = await managerGet<{ items: ClassListItem[] }>(request, '/api/classes?pageSize=100')
  const sample = report.classes
    .map((row) => list.items.find((item) => item.id === row.classId))
    .find((item): item is ClassListItem => !!item)
  expect(sample, 'the seed must hold at least one class in the current month').toBeTruthy()
  return sample!
}

/** The report-group tab (the chart mode switch has a second tab with the same text). */
function reportTab(page: Page, name: string) {
  return page.getByRole('tablist', { name: 'Nhóm báo cáo' }).getByRole('tab', { name, exact: true })
}

async function openReports(page: Page, tab?: 'Lớp học' | 'Doanh thu' | 'Điểm danh' | 'Thành viên') {
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/reports')
  await expect(page.getByRole('tablist', { name: 'Nhóm báo cáo' })).toBeVisible()
  if (tab) await reportTab(page, tab).click()
}

/** Records the report requests of a kind ("classes", "revenue"...) so a test can assert the real query string. */
function recordReportRequests(page: Page, kind: string): URL[] {
  const urls: URL[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname === `/api/reports/${kind}`) urls.push(url)
  })
  return urls
}

const emptyMembers = {
  fromDate: MONTH_START, toDate: TODAY, newMemberCount: 0, activeMembershipCount: 0,
  expiringMemberships: [], checkInCount: 0, newMembersByDay: [], checkInsByDay: [],
}

test.describe('G15 report data mapping', () => {
  test('classes report shows the real sport and coach names of every row', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const api = await managerGet<ClassesReport>(request, `/api/reports/classes?fromDate=${MONTH_START}&toDate=${TODAY}`)
    const named = api.classes.filter((c) => c.sportName && c.coachName)
    expect(named.length, 'the seed must hold at least one class in the current month').toBeGreaterThan(0)
    await openReports(page, 'Lớp học')
    const rows = page.getByTestId('report-class-row')
    // The table lists classes A → Z by default, whatever order the API answers in.
    const classes = [...api.classes].sort((a, b) => a.name.localeCompare(b.name, 'vi'))
    for (let start = 0; start < classes.length; start += 10) {
      if (start) {
        await page.locator('section').filter({ has: rows }).last().getByRole('button', { name: 'Trang sau' }).click()
      }
      const expected = classes.slice(start, start + 10)
      await expect(rows).toHaveCount(expected.length)
      for (const [index, cls] of expected.entries()) {
        await expect(rows.nth(index)).toContainText(cls.name)
        const cells = rows.nth(index).getByRole('cell')
        await expect(cells.nth(1)).toHaveText(cls.sportName ?? '—')
        await expect(cells.nth(2)).toHaveText(cls.coachName ?? '—')
      }
    }
  })

  test('INTERCEPTED attendance rows show real names and a placeholder only for a genuinely missing value', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await page.route('**/api/reports/attendance**', (route) => route.fulfill({ json: {
      fromDate: MONTH_START, toDate: TODAY, present: 8, late: 1, absent: 1, attendanceRate: 0.9,
      classes: [
        { classId: 901, className: 'Lớp thử A', present: 5, late: 1, absent: 0, attendanceRate: 1, sportName: 'Bơi lội', coachName: 'Nguyễn Minh' },
        { classId: 902, className: 'Lớp thử B', present: 3, late: 0, absent: 1, attendanceRate: 0.75, sportName: null, coachName: null },
      ],
    } }))
    await openReports(page, 'Điểm danh')
    const rows = page.getByTestId('report-attendance-row')
    await expect(rows).toHaveCount(2)
    await expect(rows.nth(0).getByRole('cell').nth(1)).toHaveText('Bơi lội')
    await expect(rows.nth(0).getByRole('cell').nth(2)).toHaveText('Nguyễn Minh')
    await expect(rows.nth(1).getByRole('cell').nth(1)).toHaveText('—')
    await expect(rows.nth(1).getByRole('cell').nth(2)).toHaveText('—')
  })

  test('INTERCEPTED a members report with only aggregate numbers stays exportable and shows no invented fields', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const exportUrls: URL[] = []
    await page.route('**/api/reports/members/export**', async (route: Route) => {
      exportUrls.push(new URL(route.request().url()))
      await route.fulfill({
        status: 200,
        body: Buffer.from('PK-fake-xlsx'),
        headers: {
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': 'attachment; filename="report-members-test.xlsx"',
          'access-control-expose-headers': 'Content-Disposition',
        },
      })
    })
    let payload: unknown = { ...emptyMembers, activeMembershipCount: 7 }
    await page.route('**/api/reports/members?**', (route) => route.fulfill({ json: payload }))
    await openReports(page)
    // activeMembershipCount > 0, no daily rows, no expiring rows.
    await expect(page.getByTestId('report-export-xlsx')).toBeEnabled()
    await expect(page.getByTestId('report-export-pdf')).toBeEnabled()
    await expect(page.getByTestId('report-empty')).toHaveCount(0)
    const download = page.waitForEvent('download')
    await page.getByTestId('report-export-xlsx').click()
    expect((await download).suggestedFilename()).toBe('report-members-test.xlsx')
    expect(exportUrls).toHaveLength(1)
    expect(exportUrls[0].searchParams.get('format')).toBe('xlsx')
    expect(exportUrls[0].searchParams.get('fromDate')).toBe(MONTH_START)
    expect(exportUrls[0].searchParams.get('toDate')).toBe(TODAY)

    // expiringMemberships.length > 0 only.
    payload = {
      ...emptyMembers,
      expiringMemberships: [{ membershipId: 31, memberId: 5, memberName: 'Trần Thị Hạn', endDate: TODAY }],
    }
    await expect(page.getByRole('button', { name: 'Tải lại' })).toHaveCount(0)
    await page.reload()
    const row = page.getByTestId('report-expiring-row')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Trần Thị Hạn')
    await expect(row).toContainText('#31')
    await expect(page.getByTestId('report-export-pdf')).toBeEnabled()

    // Nothing at all: empty message, export disabled.
    payload = emptyMembers
    await page.reload()
    await expect(page.getByTestId('report-empty')).toBeVisible()
    await expect(page.getByTestId('report-export-xlsx')).toBeDisabled()
    await expect(page.getByTestId('report-export-pdf')).toBeDisabled()
  })
})

test.describe('G15 server-side filters', () => {
  test('sport, coach and status filters are sent to the API and the rows equal the API result', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const sample = await reportedSample(request)
    const urls = recordReportRequests(page, 'classes')
    await openReports(page, 'Lớp học')

    await chooseOption(selectTrigger(page, 'Môn học'), sample.sportName)
    await expect.poll(() => urls.at(-1)?.searchParams.get('sportId')).toBe(String(sample.sportId))
    const bySport = await managerGet<ClassesReport>(
      request, `/api/reports/classes?fromDate=${MONTH_START}&toDate=${TODAY}&sportId=${sample.sportId}`)
    await expect(page.getByTestId('report-class-row')).toHaveCount(Math.min(10, bySport.classes.length))

    await chooseOption(selectTrigger(page, 'Huấn luyện viên'), sample.coachName)
    await expect.poll(() => urls.at(-1)?.searchParams.get('coachId')).toBe(String(sample.coachId))
    const combined = await managerGet<ClassesReport>(
      request, `/api/reports/classes?fromDate=${MONTH_START}&toDate=${TODAY}&sportId=${sample.sportId}&coachId=${sample.coachId}`)
    await expect(page.getByTestId('report-class-row')).toHaveCount(Math.min(10, combined.classes.length))

    // Status: a value no class has yields the empty state, never a client-side filtered page.
    await chooseOption(selectTrigger(page, 'Trạng thái lớp'), 'Nháp')
    await expect.poll(() => urls.at(-1)?.searchParams.get('status')).toBe('DRAFT')
    const last = urls.at(-1)!
    expect(last.searchParams.get('sportId')).toBe(String(sample.sportId))
    expect(last.searchParams.get('coachId')).toBe(String(sample.coachId))
    const drafts = await managerGet<ClassesReport>(
      request, `/api/reports/classes?fromDate=${MONTH_START}&toDate=${TODAY}&sportId=${sample.sportId}&coachId=${sample.coachId}&status=DRAFT`)
    await expect(page.getByTestId('report-class-row')).toHaveCount(Math.min(10, drafts.classes.length))
  })

  test('changing the sport clears an incompatible course and never requests the stale combination', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const courses = await managerGet<{ items: Array<{ id: number; sportId: number; sportName: string; name: string }> }>(
      request, '/api/courses?pageSize=100')
    const first = courses.items[0]
    const other = courses.items.find((c) => c.sportId !== first.sportId)
    expect(other, 'the seed must hold courses of two different sports').toBeTruthy()
    const urls = recordReportRequests(page, 'classes')
    await openReports(page, 'Lớp học')

    await chooseOption(selectTrigger(page, 'Môn học'), first.sportName)
    await chooseOption(selectTrigger(page, 'Khóa học'), first.name)
    await expect.poll(() => urls.at(-1)?.searchParams.get('courseId')).toBe(String(first.id))

    const before = urls.length
    await chooseOption(selectTrigger(page, 'Môn học'), other!.sportName)
    await expectSelectedText(selectTrigger(page, 'Khóa học'), 'Tất cả')
    await expect.poll(() => urls.at(-1)?.searchParams.get('sportId')).toBe(String(other!.sportId))
    // No request combines the new sport with the old course.
    for (const url of urls.slice(before)) expect(url.searchParams.get('courseId')).toBeNull()
    await expect(page.getByText('Đã bỏ chọn bộ lọc không còn phù hợp').first()).toBeVisible()
  })

  test('INTERCEPTED an obsolete slow answer never overwrites the newer filter result', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const classRow = (name: string) => ({
      classId: 1, name, status: 'OPEN', capacity: 10, enrolledCount: 5, occupancyRate: 0.5, isLowEnrollment: false,
      standardSessions: 10, actualSessions: 11, completedSessions: 3, unrecordedSessions: 0, averageClassRating: null, averageCoachRating: null, sportName: 'Bơi lội', coachName: 'Nguyễn Minh',
    })
    await page.route('**/api/reports/classes**', async (route) => {
      const status = new URL(route.request().url()).searchParams.get('status')
      if (status === 'OPEN') {
        await new Promise((resolve) => setTimeout(resolve, 2500))
        await route.fulfill({ json: { fromDate: MONTH_START, toDate: TODAY, averageOccupancyRate: 0.5, classes: [classRow('LỚP CŨ')] } })
      } else if (status === 'ONGOING') {
        await route.fulfill({ json: { fromDate: MONTH_START, toDate: TODAY, averageOccupancyRate: 0.5, classes: [classRow('LỚP MỚI')] } })
      } else {
        await route.continue()
      }
    })
    await openReports(page, 'Lớp học')
    await chooseOption(selectTrigger(page, 'Trạng thái lớp'), 'Mở đăng ký')
    await chooseOption(selectTrigger(page, 'Trạng thái lớp'), 'Đang diễn ra')
    await expect(page.getByTestId('report-class-row')).toContainText('LỚP MỚI')
    await page.waitForTimeout(3000) // the slow, obsolete answer arrives now
    await expect(page.getByTestId('report-class-row')).toContainText('LỚP MỚI')
    await expect(page.getByText('LỚP CŨ')).toHaveCount(0)
  })

  test('INTERCEPTED an API failure shows a retry, keeps the filters, and empty data disables export', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    let failNext = true
    await page.route('**/api/reports/classes**', async (route) => {
      if (new URL(route.request().url()).searchParams.get('status') === 'FINISHED') {
        if (failNext) {
          failNext = false
          await route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Máy chủ báo cáo đang lỗi.' } })
        } else {
          await route.fulfill({ json: { fromDate: MONTH_START, toDate: TODAY, averageOccupancyRate: 0, classes: [] } })
        }
      } else {
        await route.continue()
      }
    })
    await openReports(page, 'Lớp học')
    await chooseOption(selectTrigger(page, 'Trạng thái lớp'), 'Đã kết thúc')
    await expect(page.getByText('Lỗi báo cáo')).toBeVisible()
    await expect(page.getByTestId('report-export-xlsx')).toBeDisabled()
    await page.getByRole('button', { name: 'Thử lại' }).first().click()
    await expect(page.getByTestId('report-empty')).toBeVisible()
    await expect(page.getByTestId('report-export-xlsx')).toBeDisabled()
    await expect(page.getByTestId('report-export-pdf')).toBeDisabled()
    // The selection survived the failure, the retry and the empty result; switching tabs keeps it too.
    await expectSelectedText(selectTrigger(page, 'Trạng thái lớp'), 'Đã kết thúc')
    await reportTab(page, 'Điểm danh').click()
    await reportTab(page, 'Lớp học').click()
    await expectSelectedText(selectTrigger(page, 'Trạng thái lớp'), 'Đã kết thúc')
  })

  test('an invalid date range sends no request and disables export', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const urls = recordReportRequests(page, 'classes')
    await openReports(page, 'Lớp học')
    await expect(page.getByTestId('report-class-row').first()).toBeVisible()
    const before = urls.length
    await pickDate(datePickerTrigger(page, 'Từ ngày'), `${Number(TODAY.slice(0, 4)) - 2}-01-01`)
    await expect(page.getByText(/tối đa 366 ngày/)).toBeVisible()
    await expect(page.getByTestId('report-export-xlsx')).toBeDisabled()
    expect(urls.length).toBe(before)
  })

  test('INTERCEPTED revenue filters reach the API; the collector list comes from an unfiltered lookup', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const body = (collected: boolean) => ({
      fromDate: MONTH_START, toDate: TODAY, groupBy: 'day', grossAmount: 500000, refundedAmount: 0, netAmount: 500000,
      periods: [{ date: TODAY, grossAmount: 500000, refundedAmount: 0, netAmount: 500000 }],
      byOrderType: [{ key: 'MEMBERSHIP', amount: 500000 }], byMethod: [{ key: 'CASH', amount: 500000 }],
      cashByCollector: collected ? [{ userId: 11, name: 'Lê Lan Lễ Tân', date: TODAY, amount: 500000 }] : [],
      byMembershipPlan: [], bySport: [],
    })
    const urls = recordReportRequests(page, 'revenue')
    await page.route('**/api/reports/revenue?**', (route) => {
      const q = new URL(route.request().url()).searchParams
      return route.fulfill({ json: body(!q.has('orderType') && !q.has('method') && !q.has('collectedBy')) })
    })
    await openReports(page, 'Doanh thu')
    await chooseOption(selectTrigger(page, 'Loại đơn'), 'Gói thành viên')
    await chooseOption(selectTrigger(page, 'Phương thức thanh toán'), 'Tiền mặt')
    await chooseOption(selectTrigger(page, 'Người thu'), 'Lê Lan Lễ Tân')
    await expect.poll(() => {
      const q = urls.at(-1)?.searchParams
      return q ? [q.get('orderType'), q.get('method'), q.get('collectedBy'), q.get('groupBy')].join('|') : ''
    }).toBe('MEMBERSHIP|CASH|11|day')
    // The lookup request that fed the collector options carried no other filter.
    const lookups = urls.filter((u) => !u.searchParams.has('orderType') && !u.searchParams.has('method') && !u.searchParams.has('collectedBy'))
    expect(lookups.length).toBeGreaterThan(0)
  })
})

test.describe('G15 Excel and PDF export parity', () => {
  test('both files represent the filters on screen and render Vietnamese text', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const sample = await reportedSample(request)
    await openReports(page, 'Lớp học')
    await chooseOption(selectTrigger(page, 'Môn học'), sample.sportName)
    await expect(page.getByTestId('report-class-row').first()).toBeVisible()

    const exports: URL[] = []
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (/\/api\/reports\/[^/]+\/export$/.test(url.pathname)) exports.push(url)
    })
    const dir = mkdtempSync(join(tmpdir(), 'scms-report-'))

    const xlsxEvent = page.waitForEvent('download')
    await page.getByTestId('report-export-xlsx').click()
    const xlsx = await xlsxEvent
    expect(xlsx.suggestedFilename()).toMatch(/^(kinetra-)?report-classes-.*\.xlsx$/)
    const xlsxPath = join(dir, 'report.xlsx')
    writeFileSync(xlsxPath, await readStream(await xlsx.createReadStream()))
    const sheetText = execFileSync('unzip', ['-p', xlsxPath, 'xl/sharedStrings.xml'], { encoding: 'utf8' })
    expect(sheetText).toContain(`Mã môn ${sample.sportId}`)
    expect(sheetText).toContain('Báo cáo lớp')
    expect(sheetText).toContain(sample.sportName)

    const pdfEvent = page.waitForEvent('download')
    await page.getByTestId('report-export-pdf').click()
    const pdf = await pdfEvent
    expect(pdf.suggestedFilename()).toMatch(/^(kinetra-)?report-classes-.*\.pdf$/)
    const pdfPath = join(dir, 'report.pdf')
    writeFileSync(pdfPath, await readStream(await pdf.createReadStream()))
    expect(execFileSync('head', ['-c', '5', pdfPath], { encoding: 'utf8' })).toBe('%PDF-')
    const pdfText = execFileSync('pdftotext', ['-layout', pdfPath, '-'], { encoding: 'utf8' })
    expect(pdfText).toContain('Báo cáo lớp')
    expect(pdfText).toContain(`Mã môn ${sample.sportId}`)

    // Both requests carry exactly the selection on screen.
    expect(exports).toHaveLength(2)
    for (const url of exports) {
      expect(url.pathname).toBe('/api/reports/classes/export')
      expect(url.searchParams.get('sportId')).toBe(String(sample.sportId))
      expect(url.searchParams.get('fromDate')).toBe(MONTH_START)
      expect(url.searchParams.get('toDate')).toBe(TODAY)
    }
  })
})

async function readStream(stream: NodeJS.ReadableStream | null): Promise<Buffer> {
  if (!stream) throw new Error('the download has no content')
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer))
  return Buffer.concat(chunks)
}

test('report pages raise no uncaught page errors', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API is not running')
  const errors = trackPageErrors(page)
  await openReports(page)
  for (const tab of ['Lớp học', 'Doanh thu', 'Điểm danh', 'Thành viên'] as const) {
    await reportTab(page, tab).click()
    await expect(page.getByTestId('report-loading')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})
