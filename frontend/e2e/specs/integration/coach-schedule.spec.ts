import { expect, test, type Page } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { expectSelectedText, selectTrigger } from '../../helpers/base-ui-select.ts'
import { navEntry } from '../../helpers/portal-nav.ts'
import { sessionOption } from '../../helpers/integration/coach-ui.ts'
import { expectNoSessionOnDay, expectSessionOnDay } from '../../helpers/integration/schedule-board.ts'
import {
  OWN_CLASS,
  removeCoachScheduleData,
  seedCoachScheduleData,
  SUB_LATER_CLASS,
  SUB_TODAY_CLASS,
  type CoachScheduleIds,
  withoutCoachPermissions,
} from '../../helpers/integration/coach-schedule-data.ts'

let ids: CoachScheduleIds
test.beforeAll(() => { ids = seedCoachScheduleData() })
test.afterAll(() => { removeCoachScheduleData() })

// A browser far from Vietnam must still place every session on its Vietnam day and clock time.
test.use({ timezoneId: 'America/Los_Angeles' })

const SCHEDULE_API = '**/api/coaches/me/schedule*'
const EMPTY = 'Bạn chưa có buổi dạy nào trong khoảng này.'

// The Coach home is now the overview dashboard; the teaching schedule (C01) is the "Lịch Dạy" entry of the sidebar.
async function openSchedule(page: Page) {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await (await navEntry(page, 'Huấn Luyện', 'Lịch Dạy')).click()
  await expect(page).toHaveURL('/coach/schedule')
  await expect(page.getByRole('heading', { level: 1, name: /Lịch dạy/i })).toBeVisible()
}

async function jumpTo(page: Page, date: string) {
  await page.getByLabel('Đi tới ngày').fill(date)
  await page.getByRole('button', { name: 'Đi tới', exact: true }).click()
}

const period = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text })

test.describe('C01 Coach schedule', () => {
  test('week view shows Vietnam days, substitute and cancelled markers, only own teaching', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    await openSchedule(page)
    const request = page.waitForRequest((candidate) =>
      candidate.url().includes('/api/coaches/me/schedule?fromDate=2032-03-08&toDate=2032-03-14'))
    await jumpTo(page, '10/03/2032')
    await request
    await expect(period(page, '08/03/2032 – 14/03/2032')).toBeVisible()

    const grid = page.getByRole('group', { name: 'Lịch dạy theo giờ' })
    // Day columns have no accessible name any more: the day of a session is the column it is drawn in (see support/schedule-board.ts).
    await expectSessionOnDay(grid, '08', new RegExp(`00:30.*01:30.*${OWN_CLASS}`))
    await expect(grid.getByText('07', { exact: true }), 'a week from 08/03 has no column for 07/03').toHaveCount(0)
    await expectSessionOnDay(grid, '09', new RegExp(`${SUB_LATER_CLASS}.*Dạy thay`))
    await expectNoSessionOnDay(grid, '10')
    await expectSessionOnDay(grid, '12', new RegExp(`${OWN_CLASS}.*Đã hủy`))
    await expect(page.getByText('2 buổi dạy trong tuần · 1 buổi dạy thay · 1 buổi đã hủy')).toBeVisible()

    await page.getByRole('button', { name: 'Tuần sau' }).click()
    await expect(period(page, '15/03/2032 – 21/03/2032')).toBeVisible()
    await expect(page.getByText(EMPTY)).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('month view requests whole weeks and counts only the days of the month', async ({ page }) => {
    await openSchedule(page)
    await page.getByRole('button', { name: 'Tháng', exact: true }).click()
    const request = page.waitForRequest((candidate) =>
      candidate.url().includes('/api/coaches/me/schedule?fromDate=2032-03-01&toDate=2032-04-04'))
    await jumpTo(page, '10/03/2032')
    await request
    await expect(period(page, 'Tháng 03/2032')).toBeVisible()

    const grid = page.getByRole('group', { name: 'Lịch dạy theo tháng' })
    const day = (date: string) => grid.getByRole('region', { name: new RegExp(date) })
    await expect(day('09/03/2032').getByRole('button', { name: /Dạy thay/ })).toContainText('Dạy thay')
    await expect(day('12/03/2032').getByRole('button', { name: /Đã hủy/ })).toBeVisible()
    await expect(day('01/04/2032').getByRole('button')).toHaveCount(1)
    await expect(page.getByText('2 buổi dạy trong tháng · 1 buổi dạy thay · 1 buổi đã hủy')).toBeVisible()

    await page.getByRole('button', { name: 'Tháng sau' }).click()
    await expect(period(page, 'Tháng 04/2032')).toBeVisible()
    await expect(page.getByText('1 buổi dạy trong tháng · 0 buổi dạy thay')).toBeVisible()

    await jumpTo(page, '10/06/2032')
    await expect(page.getByText(EMPTY)).toBeVisible()
  })

  test('a slow answer for a period already left never replaces the current one', async ({ page }) => {
    await openSchedule(page)
    let slowStarted = false
    await page.route(SCHEDULE_API, async (route) => {
      if (route.request().url().includes('fromDate=2032-03-08')) {
        slowStarted = true
        await new Promise((resolve) => setTimeout(resolve, 1_500))
      }
      // The request of an abandoned period may already be cancelled by the page.
      await route.continue().catch(() => undefined)
    })
    await jumpTo(page, '10/03/2032')
    await expect(page.getByText('Đang tải lịch…')).toBeVisible()
    await expect.poll(() => slowStarted).toBe(true)
    await page.getByRole('button', { name: 'Tuần sau' }).click()
    await expect(page.getByText(EMPTY)).toBeVisible()
    await page.waitForTimeout(2_000)
    await expect(period(page, '15/03/2032 – 21/03/2032')).toBeVisible()
    await expect(page.getByText(OWN_CLASS)).toHaveCount(0)
    await expect(page.getByText(EMPTY)).toBeVisible()
  })

  test('a failed load explains itself and can be retried', async ({ page }) => {
    await openSchedule(page)
    await page.route(SCHEDULE_API, (route) => route.fulfill({ status: 500, json: { message: 'Lỗi thử nghiệm.' } }))
    await jumpTo(page, '10/03/2032')
    await expect(page.getByText('Không tải được lịch dạy')).toBeVisible()
    await expect(page.getByText(EMPTY)).toHaveCount(0)
    await page.unroute(SCHEDULE_API)
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('button', { name: new RegExp(SUB_LATER_CLASS) })).toBeVisible()
  })

  test('selecting a session opens that class and session in the session workspace', async ({ page }) => {
    await openSchedule(page)
    await page.getByRole('button', { name: new RegExp(`${SUB_TODAY_CLASS}.*Dạy thay`) }).click()
    await expect(page).toHaveURL(`/coach/sessions?classId=${ids.subTodayClass}&sessionId=${ids.subTodaySession}`)
    // /coach/sessions?classId=…&sessionId=… opens on the quick picker with both Selects already set.
    await expectSelectedText(selectTrigger(page, 'Lớp học'), SUB_TODAY_CLASS)
    await expectSelectedText(selectTrigger(page, 'Buổi học'), sessionOption(1))

    await page.goto('/coach/schedule')
    await jumpTo(page, '10/03/2032')
    await page.getByRole('button', { name: new RegExp(`00:30.*${OWN_CLASS}`) }).click()
    await expectSelectedText(selectTrigger(page, 'Lớp học'), OWN_CLASS)
    await expectSelectedText(selectTrigger(page, 'Buổi học'), sessionOption(1))
  })

  test('the center schedule is offered with the permission and states that it is not available yet', async ({ page, request }) => {
    await openSchedule(page)
    const requests: string[] = []
    await page.getByRole('button', { name: 'Xem lịch toàn trung tâm' }).click()
    page.on('request', (candidate) => {
      if (/\/api\/(sessions|coaches\/me\/schedule)/.test(candidate.url())) requests.push(candidate.url())
    })
    await expect(page.getByText('Lịch toàn trung tâm chưa khả dụng')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Lịch dạy theo giờ' })).toHaveCount(0)
    expect(requests).toEqual([])
    await page.getByRole('button', { name: 'Về lịch của tôi' }).click()
    await expect(page.getByLabel('Đi tới ngày')).toBeVisible()

    await withoutCoachPermissions(request, ['schedule.view_all'], async () => {
      const me = page.waitForResponse((response) => response.url().includes('/api/auth/me'))
      await page.goto('/coach/schedule')
      await me
      await expect(page.getByLabel('Đi tới ngày')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Xem lịch toàn trung tâm' })).toHaveCount(0)
    })
  })

  test('on a phone the week and the month are lists without sideways scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openSchedule(page)
    await jumpTo(page, '10/03/2032')
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
    for (const view of ['Tuần', 'Tháng']) {
      await page.getByRole('button', { name: view, exact: true }).click()
      await expect(page.getByRole('button', { name: new RegExp(SUB_LATER_CLASS) })).toBeVisible()
      await expect.poll(fits).toBe(true)
    }
  })
})
