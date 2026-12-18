import { expect, test, type Page } from '@playwright/test'
import { getSystemSetting, setSystemSetting } from '../../helpers/integration/db.ts'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { expectSelectedText, selectTrigger } from '../../helpers/base-ui-select.ts'
import { expectErrorPage } from '../../helpers/error-page.ts'
import { navEntry } from '../../helpers/portal-nav.ts'
import { findOnTablePage } from '../../helpers/table-page.ts'
import { classFilterSelect, sessionOption } from '../../helpers/integration/coach-ui.ts'
import {
  FLAGGED_MEMBER,
  GOAL,
  INJURY,
  OWN_CLASS,
  PENDING_MEMBER,
  PLAIN_MEMBER,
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

async function openClass(page: Page, classId: number, name: string) {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto(`/coach/classes/${classId}`)
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
}

const roster = (page: Page) => page.getByRole('region', { name: 'Học viên đã thanh toán' })
const row = (page: Page, member: string) => roster(page).getByRole('row').filter({ hasText: member })
/** Goals, injury notes and the health detail live in the member dialog, not in the table. */
async function openMember(page: Page, member: string) {
  await row(page, member).getByRole('button', { name: `Xem chi tiết học viên ${member}` }).click()
  return page.getByRole('dialog', { name: member })
}

test.describe('C02 My classes', () => {
  test('lists own and substitute classes only and opens a class', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await (await navEntry(page, 'Huấn Luyện', 'Lớp Phụ Trách')).click()
    await expect(page).toHaveURL('/coach/classes')
    const searchField = page.getByLabel('Tìm lớp', { exact: true })
    await searchField.fill('Bơi Ếch Cơ Bản K01')
    await searchField.press('Enter')
    const table = page.getByRole('region', { name: 'Danh sách lớp của tôi' })
    const assigned = table.getByRole('row').filter({ hasText: 'Bơi Ếch Cơ Bản K01' })
    await findOnTablePage(page, assigned)
    await expect(assigned).not.toContainText('Dạy thay')

    const search = page.getByRole('searchbox', { name: 'Tìm lớp', exact: true })
    await search.fill('Yoga Căn Bản K01')
    await search.press('Enter')
    await expect(table.getByText('Không có lớp phù hợp với bộ lọc.')).toBeVisible()

    await search.fill('E2E84')
    await search.press('Enter')
    await expect(table.getByRole('row')).toHaveCount(4)
    await expect(table.getByRole('row').filter({ hasText: OWN_CLASS })).toBeVisible()
    await expect(table.getByRole('row').filter({ hasText: OWN_CLASS })).not.toContainText('Dạy thay')
    await expect(table.getByRole('row').filter({ hasText: SUB_LATER_CLASS })).toContainText('Dạy thay')

    await page.getByRole('button', { name: `Chi tiết lớp ${OWN_CLASS}` }).click()
    await expect(page).toHaveURL(`/coach/classes/${ids.ownClass}`)
    await expect(page.getByRole('heading', { level: 1, name: OWN_CLASS })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('the owner reads goals, injury notes and warnings without ever being told someone is healthy', async ({ page }) => {
    await openClass(page, ids.ownClass, OWN_CLASS)
    await expect(page.getByText(/2 học viên đã thanh toán · Đã hoàn thành 0\/3 buổi/)).toBeVisible()
    await expect(row(page, FLAGGED_MEMBER).getByRole('img', { name: /Cảnh báo khai báo sức khỏe/ })).toBeVisible()
    await expect(row(page, FLAGGED_MEMBER)).not.toContainText(GOAL)
    await expect(row(page, PLAIN_MEMBER).getByRole('img', { name: /Cảnh báo khai báo sức khỏe/ })).toHaveCount(0)
    const flagged = await openMember(page, FLAGGED_MEMBER)
    await expect(flagged).toContainText(GOAL)
    await expect(flagged).toContainText(INJURY)
    await expect(flagged).toContainText('Có cảnh báo PAR-Q+')
    await page.keyboard.press('Escape')
    const plain = await openMember(page, PLAIN_MEMBER)
    await expect(plain).toContainText('Chưa ghi mục tiêu')
    await expect(plain).toContainText('Chưa có ghi chú')
    await expect(plain).toContainText('Không có cờ cảnh báo')
    await page.keyboard.press('Escape')
    await expect(page.getByText(PENDING_MEMBER)).toHaveCount(0)
    await expect(page.getByText('Không có cờ cảnh báo không có nghĩa là học viên đủ sức khỏe')).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/bình thường|khỏe mạnh/i)

    await page.getByRole('button', { name: 'Buổi học (4)' }).click()
    await expect(page.getByRole('button', { name: 'Điểm danh buổi 1' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Điểm danh buổi 3' })).toHaveCount(0)
  })

  test('without health and injury permissions neither the server nor the screen releases them', async ({ page, request }) => {
    await withoutCoachPermissions(request, ['health.view', 'injury.view'], async () => {
      const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
      const body = await (await request.get(`${E2E_API_BASE_URL}/api/classes/${ids.ownClass}`, {
        headers: { Authorization: `Bearer ${token}` },
      })).text()
      expect(body).not.toContain(INJURY)

      await openClass(page, ids.ownClass, OWN_CLASS)
      await expect(page.getByText('Ghi chú chấn thương đang ẩn')).toBeVisible()
      await expect(page.getByText('Cảnh báo khai báo sức khỏe đang ẩn')).toBeVisible()
      await expect(roster(page).getByRole('columnheader', { name: 'Ghi chú chấn thương' })).toHaveCount(0)
      await expect(roster(page).getByRole('columnheader', { name: 'Khai báo sức khỏe' })).toHaveCount(0)
      await expect(page.getByText(INJURY)).toHaveCount(0)
      await expect(page.getByRole('img', { name: /Cảnh báo khai báo sức khỏe/ })).toHaveCount(0)
      const dialog = await openMember(page, FLAGGED_MEMBER)
      await expect(dialog).toContainText(GOAL)
      await expect(dialog.getByText('Ghi chú chấn thương')).toHaveCount(0)
      await expect(dialog.getByText('Khai báo sức khỏe')).toHaveCount(0)
    })
  })

  test('a substitute sees member details on the teaching day only, and no owner-only actions', async ({ page }) => {
    const ratingRequests: string[] = []
    page.on('request', (candidate) => {
      if (candidate.url().includes('/reviews/summary')) ratingRequests.push(candidate.url())
    })
    await openClass(page, ids.subLaterClass, SUB_LATER_CLASS)
    await expect(page.getByText('Bạn đang dạy thay lớp này')).toBeVisible()
    await expect(page.getByRole('img', { name: /Cảnh báo khai báo sức khỏe/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Hồ sơ tập luyện/ })).toHaveCount(0)
    const withheld = await openMember(page, FLAGGED_MEMBER)
    await expect(withheld).toContainText('Chưa được xem')
    await expect(withheld).not.toContainText(INJURY)
    await expect(withheld).not.toContainText(GOAL)
    await expect(withheld.getByRole('button', { name: /Hồ sơ tập luyện/ })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Gửi thông báo / bài tập' })).toHaveCount(0)

    await page.goto(`/coach/classes/${ids.subTodayClass}`)
    await expect(page.getByRole('heading', { level: 1, name: SUB_TODAY_CLASS })).toBeVisible()
    const released = await openMember(page, FLAGGED_MEMBER)
    await expect(released).toContainText(GOAL)
    await expect(released).toContainText(INJURY)
    await page.keyboard.press('Escape')
    await expect(page.getByText('Bạn đang dạy thay lớp này')).toHaveCount(0)
    await expect(page.getByRole('button', { name: `Hồ sơ tập luyện của ${FLAGGED_MEMBER}` })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Gửi thông báo / bài tập' })).toHaveCount(0)
    expect(ratingRequests).toEqual([])
  })

  test('ratings appear only at the configured minimum and only with the permission', async ({ page, request }) => {
    await openClass(page, ids.ownClass, OWN_CLASS)
    await expect(page.getByTestId('c02-coach-rating')).toHaveText('4,3★')
    await expect(page.getByTestId('c02-class-rating')).toHaveText('4,7★')

    const original = getSystemSetting('training.coach_rating_min_reviews')
    try {
      setSystemSetting('training.coach_rating_min_reviews', '99')
      await page.reload()
      await expect(page.getByTestId('c02-rating-hidden')).toBeVisible()
      await expect(page.getByTestId('c02-rating-hidden')).not.toContainText(/\d/)
      await expect(page.locator('main')).not.toContainText(/4,[37]/)
    } finally {
      setSystemSetting('training.coach_rating_min_reviews', original)
    }

    await withoutCoachPermissions(request, ['review.view_own'], async () => {
      const requests: string[] = []
      page.on('request', (candidate) => {
        if (candidate.url().includes('/reviews/summary')) requests.push(candidate.url())
      })
      const me = page.waitForResponse((response) => response.url().includes('/api/auth/me'))
      await page.reload()
      await me
      await expect(row(page, FLAGGED_MEMBER)).toBeVisible()
      await expect(page.locator('[data-testid^="c02-"]')).toHaveCount(0)
      expect(requests).toEqual([])
    })
  })

  test('shortcuts open the existing plan, member profile and session screens in context', async ({ page }) => {
    await openClass(page, ids.ownClass, OWN_CLASS)
    await page.locator('main').getByRole('button', { name: 'Kế hoạch tập', exact: true }).click()
    await expect(page).toHaveURL(`/coach/plans?classId=${ids.ownClass}`)
    await expectSelectedText(classFilterSelect(page), OWN_CLASS)

    await page.goto(`/coach/classes/${ids.ownClass}`)
    await page.getByRole('button', { name: `Hồ sơ tập luyện của ${FLAGGED_MEMBER}` }).click()
    await expect(page).toHaveURL(`/coach/member-profile?classId=${ids.ownClass}&memberId=${ids.flaggedMember}`)
    await expect(page.locator('select').filter({ hasText: FLAGGED_MEMBER }).locator('option:checked')).toContainText(FLAGGED_MEMBER)

    await page.goto(`/coach/classes/${ids.ownClass}`)
    await page.getByRole('button', { name: 'Buổi học (4)' }).click()
    await page.getByRole('button', { name: 'Điểm danh buổi 1' }).click()
    await expect(page).toHaveURL(`/coach/sessions?classId=${ids.ownClass}&sessionId=${ids.ownFirstSession}`)
    await expectSelectedText(selectTrigger(page, 'Buổi học'), sessionOption(1))
  })

  test('the owner sends a message with the existing composer and sees it in the class', async ({ page }) => {
    await openClass(page, ids.ownClass, OWN_CLASS)
    await page.getByRole('button', { name: 'Gửi thông báo / bài tập' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Tiêu đề/).fill('Tin E2E84')
    await dialog.getByLabel(/Nội dung chi tiết/).fill('Noi dung E2E84')
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole('button', { name: 'Tin đã gửi (1)' }).click()
    await expect(page.getByRole('region', { name: 'Tin đã gửi' })).toContainText('Tin E2E84')
  })

  test('a slow class never leaks into the next one', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/classes')
    let slowStarted = false
    await page.route(`**/api/classes/${ids.ownClass}`, async (route) => {
      slowStarted = true
      await new Promise((resolve) => setTimeout(resolve, 1_500))
      await route.continue().catch(() => undefined)
    })
    await page.getByRole('button', { name: `Chi tiết lớp ${OWN_CLASS}` }).click()
    await expect.poll(() => slowStarted).toBe(true)
    await page.goBack()
    await page.getByRole('button', { name: `Chi tiết lớp ${SUB_LATER_CLASS}` }).click()
    await expect(page.getByText('Bạn đang dạy thay lớp này')).toBeVisible()
    await page.waitForTimeout(2_000)
    await expect(page.getByRole('heading', { level: 1, name: SUB_LATER_CLASS })).toBeVisible()
    await expect(page.getByText(INJURY)).toHaveCount(0)
    await expect(page.locator('[data-testid^="c02-"]')).toHaveCount(0)
  })

  test('a class the Coach does not teach is refused and a malformed id is not a class', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto(`/coach/classes/${FX.foreignClassId}`)
    await expectErrorPage(page, 403)
    await page.goto('/coach/classes/abc')
    await expectErrorPage(page, 404)
  })

  test('the class screen does not scroll sideways on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openClass(page, ids.ownClass, OWN_CLASS)
    await expect(roster(page)).toBeVisible()
    await expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  })
})
