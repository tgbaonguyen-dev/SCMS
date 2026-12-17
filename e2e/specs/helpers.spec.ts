import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { chooseOption, expectOptionDisabled, expectSelectedText, listOptionNames, selectTrigger } from '../helpers/base-ui-select.ts'
import { clearDate, datePickerTrigger, expectDateDisabled, expectDateEnabled, expectDateValue, pickDate } from '../helpers/date-picker.ts'
import { trackPageErrors } from '../helpers/auth.ts'

/**
 * Regression checks of the shared Playwright helpers (e2e/helpers/base-ui-select.ts and date-picker.ts) against the REAL
 * `Select` and `DatePicker` components of the application, rendered on a test-only page (e2e/helpers/harness/). They need
 * the Vite dev server only: no backend, no login, no data is read or written. They exist so that a change of the components
 * that breaks the helpers is found here, once, instead of as dozens of unrelated failures in the feature specs.
 */

// The harness lives in e2e/, outside the frontend project: Vite serves it through /@fs/ and only because e2e/vite.config.mjs allows exactly this directory.
const harnessPath = fileURLToPath(new URL('../helpers/harness/helper-harness.tsx', import.meta.url)).replaceAll('\\', '/')
const HARNESS_ENTRY = `/@fs/${harnessPath.replace(/^\//, '')}`

async function openHarness(page: Page) {
  // The document of "/" is the app's own index.html; only its entry module is swapped for the harness page.
  const original = await (await page.request.get('/')).text()
  const html = original.replace('/src/main.tsx', HARNESS_ENTRY)
  expect(html, 'the app entry must be present in index.html').not.toBe(original)
  await page.route('**/__helpers_harness__', (route) => route.fulfill({ contentType: 'text/html', body: html }))
  await page.goto('/__helpers_harness__')
  await expect(selectTrigger(page, 'Môn')).toBeVisible()
}

test.describe('Select helper (Base UI)', () => {
  test('chooses by accessible name, proves the selection, and works with several Selects on one page', async ({ page }) => {
    const errors = trackPageErrors(page)
    await openHarness(page)
    const sport = selectTrigger(page, 'Môn')
    const slot = selectTrigger(page, 'Khung giờ')

    await expectSelectedText(sport, 'Cầu lông')
    expect(await chooseOption(sport, 'Bơi lội')).toBe('Bơi lội')
    await expect(page.getByTestId('sport')).toHaveText('swim')
    // The other Select on the page is untouched, and a regular expression chooses by name too.
    await expectSelectedText(slot, 'Buổi #1')
    await chooseOption(slot, /^Buổi #2 · /)
    await expect(page.getByTestId('slot')).toHaveText('s2')
    await expect(page.getByTestId('sport')).toHaveText('swim')
    expect(errors).toEqual([])
  })

  test('the popup is rendered through a portal and lists every option', async ({ page }) => {
    await openHarness(page)
    const sport = selectTrigger(page, 'Môn')
    expect(await listOptionNames(sport)).toEqual(['Cầu lông', 'Bơi lội', 'Bơi lội (đã đóng)', 'Yoga', 'Yoga'])
    // The popup is closed again and nothing changed.
    await expect(sport).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('sport')).toHaveText('badminton')
    await sport.click()
    await expect(sport).toHaveAttribute('aria-expanded', 'true')
    const popup = page.locator(`[id="${await sport.getAttribute('aria-controls')}"]`)
    expect(await popup.evaluate((node) => node.closest('main') === null), 'the popup must live outside the page tree (portal)').toBe(true)
    await page.keyboard.press('Escape')
  })

  test('a missing option is an error and never selects another one', async ({ page }) => {
    await openHarness(page)
    const sport = selectTrigger(page, 'Môn')
    await expect(chooseOption(sport, 'Quần vợt')).rejects.toThrow(/has no option named "Quần vợt"\. Available options:.*Cầu lông/)
    await expect(sport).toHaveAttribute('aria-expanded', 'false')
    await expectSelectedText(sport, 'Cầu lông')
    await expect(page.getByTestId('sport')).toHaveText('badminton')
  })

  test('a disabled option is an error and is reported as disabled', async ({ page }) => {
    await openHarness(page)
    const sport = selectTrigger(page, 'Môn')
    await expectOptionDisabled(sport, 'Bơi lội (đã đóng)')
    await expect(chooseOption(sport, 'Bơi lội (đã đóng)')).rejects.toThrow(/is disabled/)
    await expect(sport).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('sport')).toHaveText('badminton')
  })

  test('an ambiguous name is an error (no arbitrary pick)', async ({ page }) => {
    await openHarness(page)
    const sport = selectTrigger(page, 'Môn')
    await expect(chooseOption(sport, 'Yoga')).rejects.toThrow(/ambiguous \(2 matches\)/)
    await expect(page.getByTestId('sport')).toHaveText('badminton')
  })
})

test('DatePicker accepts typed dates, checks limits and keeps the calendar in sync', async ({ page }) => {
  await openHarness(page)
  const field = datePickerTrigger(page, 'Từ ngày')
  await field.pressSequentially('15122026')
  await expect(field).toHaveValue('15/12/2026')
  await expect(page.getByTestId('from')).toHaveText('2026-12-15')
  await field.fill('31/02/2027')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await field.fill('09/12/2026')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await field.fill('16/03/2027')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByTestId('from')).toHaveText('2026-12-15')
  await field.press('Escape')
  await expect(field).toHaveValue('15/12/2026')
  await pickDate(field, '2026-12-20')
  await field.fill('01/02/2027')
  await expect(page.getByTestId('from')).toHaveText('2027-02-01')
  await clearDate(field)
  await expect(page.getByTestId('from')).toHaveText('')
})

// The date picker shows calendar dates only; running the same checks in time zones far from Vietnam proves that the helper
// never depends on the browser clock (the Vietnam business date a spec computes is exactly what is picked).
for (const timezoneId of ['Asia/Ho_Chi_Minh', 'Pacific/Auckland', 'America/Los_Angeles']) {
  test.describe(`DatePicker helper (browser time zone ${timezoneId})`, () => {
    test.use({ timezoneId })

    test('picks a date in the shown month, across months and across years, and verifies the displayed value', async ({ page }) => {
      await openHarness(page)
      const from = datePickerTrigger(page, 'Từ ngày')
      await expectDateValue(from, '')
      await pickDate(from, '2026-12-25')
      await expect(page.getByTestId('from')).toHaveText('2026-12-25')
      await expectDateValue(from, '2026-12-25')
      // Next year, three months away, then back: the 42-day grid holds neighbouring days too ("1" and "31" are ambiguous).
      await pickDate(from, '2027-03-01')
      await expect(page.getByTestId('from')).toHaveText('2027-03-01')
      await pickDate(from, '2026-12-31')
      await expect(page.getByTestId('from')).toHaveText('2026-12-31')
      await expectDateValue(from, '2026-12-31')
    })

    test('reaches a far date through the year panel', async ({ page }) => {
      await openHarness(page)
      const far = datePickerTrigger(page, 'Ngày xa')
      await expectDateValue(far, '2031-06-14')
      await pickDate(far, '2027-01-02')
      await expect(page.getByTestId('far')).toHaveText('2027-01-02')
      await pickDate(far, '2033-11-30')
      await expect(page.getByTestId('far')).toHaveText('2033-11-30')
      await expectDateValue(far, '2033-11-30')
    })

    test('disabled dates are reported, never clicked, and leave the value alone', async ({ page }) => {
      await openHarness(page)
      const from = datePickerTrigger(page, 'Từ ngày')
      await expectDateDisabled(from, '2026-12-09')
      await expectDateEnabled(from, '2026-12-10')
      await expectDateDisabled(from, '2027-03-16')
      await expectDateEnabled(from, '2027-03-15')
      await expect(pickDate(from, '2026-12-09')).rejects.toThrow(/09\/12\/2026 is disabled/)
      // A year outside the allowed range is not offered at all.
      await expect(pickDate(from, '2031-01-05')).rejects.toThrow(/Year 2031 is not offered|cannot be picked|disabled/)
      await expect(page.getByTestId('from')).toHaveText('')
      await expectDateValue(from, '')
    })

    test('an optional date is cleared through the picker and shows the placeholder again', async ({ page }) => {
      await openHarness(page)
      const optional = datePickerTrigger(page, 'Hạn tùy chọn')
      await pickDate(optional, '2026-06-15')
      await expect(page.getByTestId('bounded')).toHaveText('2026-06-15')
      await clearDate(optional)
      await expect(page.getByTestId('bounded')).toHaveText('')
    })

    test('"Hôm nay" picks the Asia/Ho_Chi_Minh calendar date even when the browser timezone is on another day', async ({ page }) => {
      // 18:30 UTC on 2026-12-10 is 01:30 on 2026-12-11 in Vietnam (UTC+7), while America/Los_Angeles is still 10:30 on 2026-12-10.
      await page.clock.setFixedTime(new Date('2026-12-10T18:30:00Z'))
      await openHarness(page)
      const from = datePickerTrigger(page, 'Từ ngày')
      await from.click()
      const popup = page.locator(`[id="${await from.getAttribute('aria-controls')}"]`)
      await popup.getByRole('button', { name: 'Hôm nay', exact: true }).click()
      await expect(page.getByTestId('from')).toHaveText('2026-12-11')
      await expectDateValue(from, '2026-12-11')
    })
  })
}
