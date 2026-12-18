import { expect, test, type Page, type Route } from '@playwright/test'
import { trackPageErrors } from '../../helpers/auth.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'
import { datePickerTrigger, pickDate } from '../../helpers/date-picker.ts'
import {
  CATALOG_ADVANCED_COURSE,
  CATALOG_BASIC_COURSE,
  CATALOG_SPORT,
  classIdByName,
  courseIdByName,
  ensureMemberPublicFixtures,
  NEEDLE_CLASS,
} from '../../helpers/integration/member-public-data.ts'

const LIST_URL = /\/api\/public\/classes(\?|$)/
const DETAIL_URL = /\/api\/public\/classes\/\d+(\?|$)/

const json = (status: number) => ({ status, contentType: 'application/json', body: JSON.stringify({ message: 'e2e' }) })

async function openSportCatalog(page: Page): Promise<void> {
  await page.goto('/classes')
  const sport = page.getByRole('button', { name: CATALOG_SPORT, exact: true })
  await expect(sport).toHaveAccessibleDescription('12 lớp đang mở')
  await sport.click()
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible()
}

const courseSelect = (page: Page) => selectTrigger(page, 'Lọc theo khóa học')

test.describe('P03 class detail — real API', () => {
  test.beforeAll(() => {
    ensureMemberPublicFixtures()
  })

  test('a class that does not exist is a real 404 with a link back to the catalog, never another class', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    const statuses: number[] = []
    page.on('response', (res) => {
      if (DETAIL_URL.test(res.url())) statuses.push(res.status())
    })
    await page.goto('/classes/99999999')

    await expect(page.getByText('Không tìm thấy lớp học', { exact: true })).toBeVisible()
    expect(statuses).toContain(404)
    // No class card or first-class fallback is rendered.
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)
    await expect(page.getByText(NEEDLE_CLASS)).toHaveCount(0)
    await page.getByRole('button', { name: 'QUAY LẠI DANH SÁCH LỚP' }).click()
    await expect(page).toHaveURL(/\/classes$/)
    expect(pageErrors.filter((e) => !e.includes('404'))).toEqual([])
  })

  test('an existing class opens its own page', async ({ page }) => {
    const id = classIdByName(NEEDLE_CLASS)
    await page.goto(`/classes/${id}`)
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(NEEDLE_CLASS, 'i') })).toBeVisible()
  })

  test('loading, server error and network failure are distinct states and Thử lại recovers', async ({ page }) => {
    const id = classIdByName(NEEDLE_CLASS)
    let mode: 'slow' | '500' | 'abort' | 'ok' = 'slow'
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(DETAIL_URL, async (route: Route) => {
      if (mode === 'slow') {
        await held
        await route.fulfill(json(500))
        return
      }
      if (mode === '500') return route.fulfill(json(500))
      if (mode === 'abort') return route.abort('failed')
      return route.continue()
    })
    await page.goto(`/classes/${id}`)
    await expect(page.getByText(/Đang tải thông tin chi tiết lớp học/)).toBeVisible()
    await expect(page.getByText('Không tìm thấy lớp học', { exact: true })).toHaveCount(0)

    mode = '500'
    release()
    await expect(page.getByText('Không thể tải thông tin lớp học')).toBeVisible()
    await expect(page.getByText('Không tìm thấy lớp học', { exact: true })).toHaveCount(0)

    mode = 'abort'
    const failedRetry = page.waitForEvent('requestfailed', request => DETAIL_URL.test(request.url()))
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await failedRetry
    await expect(page.getByText('Không thể tải thông tin lớp học')).toBeVisible()
    await expect(page.getByText('Không tìm thấy lớp học', { exact: true })).toHaveCount(0)

    mode = 'ok'
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('heading', { level: 1, name: new RegExp(NEEDLE_CLASS, 'i') })).toBeVisible()
  })
})

test.describe('P02 catalog — server-side filtering and pagination', () => {
  test.beforeAll(() => {
    ensureMemberPublicFixtures()
  })

  test('the server owns the total, the pages and the course filter; a filter change resets to page 1', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    const queries: string[] = []
    page.on('request', (req) => {
      if (LIST_URL.test(req.url())) queries.push(new URL(req.url()).search)
    })
    await openSportCatalog(page)

    // 12 classes of the sport, page size 9: the needle class (latest start) is not on page 1.
    await expect(page.getByText('LỚP HỌC THEO KHÓA (12)')).toBeVisible()
    await expect(page.getByText('1 / 2', { exact: true })).toBeVisible()
    await expect(page.getByText(NEEDLE_CLASS, { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Trang sau' }).click()
    await expect(page.getByText('2 / 2', { exact: true })).toBeVisible()
    await expect(page.getByText(NEEDLE_CLASS, { exact: true })).toBeVisible()
    expect(queries.some((q) => q.includes('page=2'))).toBe(true)

    // Changing the course filter on page 2 returns to page 1 and asks the server for it.
    const basic = courseIdByName(CATALOG_BASIC_COURSE)
    await chooseOption(courseSelect(page), CATALOG_BASIC_COURSE)
    await expect(page.getByText('LỚP HỌC THEO KHÓA (11)')).toBeVisible()
    await expect(page.getByText('1 / 2', { exact: true })).toBeVisible()
    await expect(page.getByText(NEEDLE_CLASS, { exact: true })).toHaveCount(0)
    expect(queries.at(-1)).toContain(`courseId=${basic}`)
    expect(queries.at(-1)).toContain('page=1')

    await chooseOption(courseSelect(page), CATALOG_ADVANCED_COURSE)
    await expect(page.getByText('LỚP HỌC THEO KHÓA (1)')).toBeVisible()
    await expect(page.getByText(NEEDLE_CLASS, { exact: true })).toBeVisible()
    await expect(page.getByText(/Trang \d+ \/ \d+/)).toHaveCount(0)

    // The backend has no free-text search or availability filter (documented gap): no such control is offered.
    await expect(page.getByRole('searchbox')).toHaveCount(0)
    await expect(page.getByPlaceholder(/tìm/i)).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('a slow answer for an older filter never replaces the newer result', async ({ page }) => {
    await openSportCatalog(page)
    await page.getByRole('button', { name: 'Trang sau' }).click()
    await expect(page.getByText(NEEDLE_CLASS, { exact: true })).toBeVisible()
    const advanced = courseIdByName(CATALOG_ADVANCED_COURSE)

    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(LIST_URL, async (route: Route) => {
      if (route.request().url().includes(`courseId=${advanced}`)) await held
      await route.continue()
    })
    // The advanced query (slow) is superseded by the basic one (fast).
    await chooseOption(courseSelect(page), CATALOG_ADVANCED_COURSE)
    await chooseOption(courseSelect(page), CATALOG_BASIC_COURSE)
    await expect(page.getByText('LỚP HỌC THEO KHÓA (11)')).toBeVisible()
    release()
    await page.waitForTimeout(500)
    await expect(page.getByText('LỚP HỌC THEO KHÓA (11)')).toBeVisible()
    await expect(page.getByText(NEEDLE_CLASS, { exact: true })).toHaveCount(0)
  })

  test('error shows a retry and never "no classes"; an empty result offers to clear the filters', async ({ page }) => {
    let down = true
    await page.route(LIST_URL, async (route: Route) => {
      if (down) return route.fulfill(json(500))
      return route.continue()
    })
    await page.goto('/classes')
    await expect(page.getByText('Không thể tải danh sách lớp học')).toBeVisible()
    await expect(page.getByText('Không tìm thấy lớp học phù hợp')).toHaveCount(0)

    down = false
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByText(/LỚP HỌC THEO KHÓA \(\d+\)/)).toBeVisible()

    await pickDate(datePickerTrigger(page, 'Khai giảng từ ngày'), '2028-06-15')
    await expect(page.getByText('Không tìm thấy lớp học phù hợp')).toBeVisible()
    await page.getByRole('button', { name: 'XÓA BỘ LỌC' }).click()
    await expect(page.getByText(/LỚP HỌC THEO KHÓA \(\d+\)/)).toBeVisible()
  })

  test('a network failure is also a retryable error', async ({ page }) => {
    let down = true
    await page.route(LIST_URL, async (route: Route) => {
      if (down) return route.abort('failed')
      return route.continue()
    })
    await page.goto('/classes')
    await expect(page.getByText('Không thể tải danh sách lớp học')).toBeVisible()
    down = false
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByText(/LỚP HỌC THEO KHÓA \(\d+\)/)).toBeVisible()
  })
})
