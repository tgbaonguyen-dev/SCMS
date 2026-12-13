import { expect, test } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { pickClass } from '../../helpers/integration/coach-ui.ts'
import { clearDate, datePickerTrigger, expectDateDisabled, expectDateValue, pickDate } from '../../helpers/date-picker.ts'

/**
 * C07 class messages. Real API, except the test marked INTERCEPTED. Messages cannot be deleted
 * through the API, so each run leaves uniquely titled messages in the disposable test database.
 * The class has two enrolled members after e2e/fixtures/c03-session-prep.sql (one before it).
 */

async function openModal(page: import('@playwright/test').Page) {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/sessions')
  await pickClass(page, FX.classLabel)
  await page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/ }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  return dialog
}

test.describe('C07 class messages', () => {

  test('limits, past due date, two-step confirmation with recipient count, and a single send', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    const dialog = await openModal(page)

    const title = dialog.getByLabel(/^Tiêu đề/)
    await title.fill('T'.repeat(160))
    expect(await title.inputValue()).toHaveLength(150)
    const content = dialog.getByLabel(/^Nội dung chi tiết/)
    await content.fill('N'.repeat(2100))
    expect(await content.inputValue()).toHaveLength(2000)

    const unique = `E2E tin nhan ${Date.now()}`
    await title.fill(unique)
    await content.fill('Nội dung thử nghiệm.')

    const posts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith(`/api/classes/${FX.classId}/messages`)) posts.push(req.url())
    })

    // A past due date cannot be chosen: the picker disables every day before today (Vietnam), so nothing can be sent with one.
    const dueDate = datePickerTrigger(dialog, /Hạn hoàn thành BTVN/)
    await expectDateDisabled(dueDate, vnDateOf(new Date(Date.now() - 24 * 3600_000)))
    await expectDateValue(dueDate, '')
    expect(posts).toHaveLength(0)

    // An optional due date can be set and cleared again through the picker.
    const today = vnDateOf(new Date())
    await pickDate(dueDate, today)
    await clearDate(dueDate)
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    const confirm = dialog.getByTestId('c07-confirm')
    await expect(confirm).toContainText(/cả lớp \(\d+ học viên đang theo học\)/)
    await expect(confirm).toContainText('không thể thu hồi')
    expect(posts).toHaveLength(0)

    await dialog.getByRole('button', { name: 'Quay lại sửa' }).click()
    await expect(title).toHaveValue(unique)
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).dblclick()
    await expect(page.getByText(/Đã gửi (bài tập về nhà|thông báo lớp)/)).toBeVisible()
    expect(posts).toHaveLength(1)

    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const list = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages?pageSize=50`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const titles = ((await list.json()) as { items: Array<{ title: string }> }).items.map((m) => m.title)
    expect(titles.filter((t) => t === unique)).toHaveLength(1)
    expect(pageErrors).toEqual([])
  })

  // INTERCEPTED-RESPONSE test: the failure is simulated by fulfilling POST with HTTP 500.
  test('a failed send returns to the form with the draft intact (intercepted failure)', async ({ page }) => {
    const dialog = await openModal(page)
    await dialog.getByLabel(/^Tiêu đề/).fill('Bản nháp giữ nguyên')
    await dialog.getByLabel(/^Nội dung chi tiết/).fill('Nội dung bản nháp')
    await page.route(`**/api/classes/${FX.classId}/messages`, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Máy chủ gặp sự cố.' } })
        : route.continue(),
    )
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).click()
    // The error is announced as an alert toast (InlineBanner routes through the toast system), outside the dialog element.
    await expect(page.getByRole('alert').filter({ hasText: 'Máy chủ gặp sự cố.' })).toBeVisible()
    await expect(dialog.getByLabel(/^Tiêu đề/)).toHaveValue('Bản nháp giữ nguyên')
    await expect(dialog.getByLabel(/^Nội dung chi tiết/)).toHaveValue('Nội dung bản nháp')
    await expect(dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' })).toBeVisible()
  })

  // H3: the backend does not deliver email, so the UI must neither offer nor send it.
  test('email delivery is shown as unsupported, never requested, and Escape closes the dialog', async ({ page, request }) => {
    const dialog = await openModal(page)
    const checkbox = dialog.getByRole('checkbox', { name: /Gửi kèm email thông báo/ })
    await expect(checkbox).toBeDisabled()
    await expect(checkbox).not.toBeChecked()
    await expect(dialog.getByTestId('c07-email-unsupported')).toContainText('Chưa hỗ trợ')

    const bodies: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith(`/api/classes/${FX.classId}/messages`)) bodies.push(req.postData() ?? '')
    })
    const unique = `E2E khong email ${Date.now()}`
    await dialog.getByLabel(/^Tiêu đề/).fill(unique)
    await dialog.getByLabel(/^Nội dung chi tiết/).fill('Chỉ thông báo trong ứng dụng.')
    await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
    await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).click()
    await expect(page.getByText(/Đã gửi (bài tập về nhà|thông báo lớp)/)).toBeVisible()
    expect(bodies).toHaveLength(1)
    expect((JSON.parse(bodies[0]) as { sendEmail: boolean }).sendEmail).toBe(false)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const list = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages?pageSize=50`, { headers: { Authorization: `Bearer ${token}` } })
    const stored = ((await list.json()) as { items: Array<{ title: string; sendEmail: boolean }> }).items.find((m) => m.title === unique)
    expect(stored?.sendEmail).toBe(false)

    await openModal(page)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

// M8: the same Vietnam business date must be accepted in any browser time zone. The browser clock is
// fixed so that the browser's calendar date differs from the Vietnam date; the real backend then
// validates the due date (it uses the Vietnam date as well).
function vnDateOf(instant: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(instant).map((x) => [x.type, x.value]),
  )
  return `${p.year}-${p.month}-${p.day}`
}

const REAL_NOW = new Date()
const VN_TODAY = vnDateOf(REAL_NOW)
const [Y, M, D] = VN_TODAY.split('-').map(Number)
// Vietnam is UTC+7: 20:00 in Vietnam is 13:00Z, 02:00 in Vietnam is 19:00Z of the previous day.
const VN_2000 = new Date(Date.UTC(Y, M - 1, D, 13, 0, 0))
const VN_0200 = new Date(Date.UTC(Y, M - 1, D - 1, 19, 0, 0))
const YESTERDAY_VN = vnDateOf(new Date(Date.UTC(Y, M - 1, D - 1, 5, 0, 0)))

for (const scenario of [
  { tz: 'Pacific/Auckland', clock: VN_2000, note: 'browser is already on the next calendar day (UTC+13)', sends: true },
  { tz: 'UTC', clock: VN_0200, note: 'browser is still on the previous calendar day', sends: false },
  { tz: 'Asia/Ho_Chi_Minh', clock: VN_2000, note: 'browser and business date agree', sends: false },
] as const) {
  test.describe(`C07 due date in ${scenario.tz} (${scenario.note})`, () => {
    test.use({ timezoneId: scenario.tz })

    test('today (Vietnam) is accepted, yesterday (Vietnam) is rejected', async ({ page, request }) => {
      const browserDate = new Intl.DateTimeFormat('en-CA', { timeZone: scenario.tz }).format(scenario.clock)
      if (scenario.tz !== 'Asia/Ho_Chi_Minh') {
        expect(browserDate, 'scenario must make the browser date differ from the Vietnam date').not.toBe(VN_TODAY)
      }
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/sessions')
      await page.clock.setFixedTime(scenario.clock)
      await pickClass(page, FX.classLabel)
      await page.getByRole('button', { name: /GỬI BTVN \/ TIN NHẮN/ }).first().click()
      const dialog = page.getByRole('dialog')
      const unique = `E2E tz ${scenario.tz} ${Date.now()}`
      await dialog.getByLabel(/^Tiêu đề/).fill(unique)
      await dialog.getByLabel(/^Nội dung chi tiết/).fill('Kiểm tra ngày theo giờ Việt Nam.')

      // Yesterday (Vietnam) is not offered by the picker, in any browser time zone; today (Vietnam) is.
      const dueDate = datePickerTrigger(dialog, /Hạn hoàn thành BTVN/)
      await expectDateDisabled(dueDate, YESTERDAY_VN)
      await expectDateValue(dueDate, '')

      await pickDate(dueDate, VN_TODAY)
      await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
      await expect(dialog.getByTestId('c07-confirm')).toBeVisible()
      await expect(dialog.getByText('không được ở quá khứ')).toHaveCount(0)

      if (scenario.sends) {
        await dialog.getByRole('button', { name: 'XÁC NHẬN GỬI' }).click()
        await expect(page.getByText(/Đã gửi bài tập về nhà/)).toBeVisible()
        const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
        const res = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages?pageSize=50`, { headers: { Authorization: `Bearer ${token}` } })
        const stored = ((await res.json()) as { items: Array<{ title: string; dueDate: string | null }> }).items.find((m) => m.title === unique)
        expect(stored?.dueDate, 'the backend accepted the Vietnam date').toBe(VN_TODAY)
      }
    })
  })
}
