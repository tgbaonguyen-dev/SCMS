import { expect, type Locator } from '@playwright/test'
import { displayDate, gridIndex, parseIso } from './date-math.ts'

export { displayDate, gridIndex, parseIso }

/**
 * Interaction helper for the shared `DatePicker` (`src/components/ui/DatePicker.tsx`).
 *
 * The control is NOT an `<input type="date">`: the trigger is a button that shows `dd/mm/yyyy` (or the placeholder), and the
 * value is chosen in a popover (portal) with a month grid. `fill('2026-12-10')` therefore cannot work, and `fill()` on the
 * trigger fails. Dates are given as ISO `YYYY-MM-DD` calendar dates (no time zone is involved: the helper never builds a
 * `Date` from the browser clock, so the Asia/Ho_Chi_Minh business date a test computes is exactly what is picked).
 *
 * What the helper does, always through the real UI:
 *   1. open the popover of THIS trigger (found through `aria-controls`, so several pickers on a page never mix up);
 *   2. read the month shown in the header ("Tháng 12, 2026") and move with "Tháng trước" / "Tháng sau", or through the
 *      year/month panel when the target is far away; every step is verified against the header text;
 *   3. click the day. The grid always has 42 cells (6 weeks, Monday first) and holds days of the neighbouring months too,
 *      so the cell is addressed by its computed position in the grid and its text is asserted before the click (a day
 *      number alone is ambiguous: "5" appears twice in most months);
 *   4. verify the trigger now shows the chosen `dd/mm/yyyy`.
 * A disabled day (outside the picker's min/max) is never clicked: `pickDate` fails with a clear message, and
 * `expectDateDisabled` / `expectDateEnabled` assert it on purpose. No validation is bypassed and no value is forced.
 */

export interface DatePickerSettings {
  timeout?: number
}

const MONTH_HEADER = /^Tháng (\d{1,2}), (\d{4})$/

/** Date picker trigger by its label, optionally limited to a scope such as a dialog (string = case-insensitive substring, like `getByLabel`). */
export function datePickerTrigger(scope: Locator | import('@playwright/test').Page, label: string | RegExp): Locator {
  return scope.getByLabel(label)
}

async function openPopover(trigger: Locator, settings: DatePickerSettings): Promise<Locator> {
  const timeout = settings.timeout
  await expect(trigger, 'the date picker must be visible').toBeVisible({ timeout })
  await expect(trigger, 'the date picker must be editable (enabled)').toBeEnabled({ timeout })
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
    await trigger.click({ timeout })
  }
  await expect(trigger, 'the date picker popover must open').toHaveAttribute('aria-expanded', 'true', { timeout })
  const popupId = await trigger.getAttribute('aria-controls')
  const popup = popupId ? trigger.page().locator(`[id="${popupId}"]`) : trigger.page().getByRole('dialog').filter({ has: trigger.page().getByRole('button', { name: 'Hôm nay' }) })
  await expect(popup, 'the date picker popover must be visible').toBeVisible({ timeout })
  return popup
}

async function closePopover(trigger: Locator, settings: DatePickerSettings): Promise<void> {
  if ((await trigger.getAttribute('aria-expanded')) === 'true') {
    await trigger.page().keyboard.press('Escape')
  }
  await expect(trigger, 'the date picker popover must close').toHaveAttribute('aria-expanded', 'false', { timeout: settings.timeout })
}

async function shownMonth(popup: Locator, settings: DatePickerSettings): Promise<{ year: number; month: number }> {
  const header = popup.getByRole('button', { name: MONTH_HEADER })
  await expect(header, 'the month header must be visible').toBeVisible({ timeout: settings.timeout })
  const match = MONTH_HEADER.exec(((await header.innerText()) ?? '').replace(/\s+/g, ' ').trim())
  if (!match) throw new Error('Cannot read the month shown by the date picker.')
  return { month: Number(match[1]), year: Number(match[2]) }
}

/** Show the month of `iso` in the popover (verified against the header after every step). */
async function showMonthOf(popup: Locator, iso: string, settings: DatePickerSettings): Promise<void> {
  const target = parseIso(iso)
  const header = popup.getByRole('button', { name: MONTH_HEADER })
  const current = await shownMonth(popup, settings)
  const distance = (target.year - current.year) * 12 + (target.month - current.month)
  if (distance === 0) return

  const expectHeader = (year: number, month: number) =>
    expect(header, `the date picker must show month ${month}/${year}`).toHaveText(`Tháng ${month}, ${year}`, { timeout: settings.timeout })

  if (Math.abs(distance) <= 24) {
    let { year, month } = current
    const step = distance > 0 ? 1 : -1
    const button = popup.getByRole('button', { name: step > 0 ? 'Tháng sau' : 'Tháng trước' })
    for (let i = 0; i < Math.abs(distance); i += 1) {
      await button.click({ timeout: settings.timeout })
      month += step
      if (month > 12) { month = 1; year += 1 }
      if (month < 1) { month = 12; year -= 1 }
      await expectHeader(year, month)
    }
    return
  }

  // Far away: the year/month panel. The year panel only lists the years the picker allows (its min/max).
  await header.click({ timeout: settings.timeout })
  const yearButton = popup.getByRole('button', { name: String(target.year), exact: true })
  if ((await yearButton.count()) === 0) {
    throw new Error(`Year ${target.year} is not offered by the date picker (outside its allowed range), so ${iso} cannot be picked.`)
  }
  await yearButton.click({ timeout: settings.timeout })
  await header.click({ timeout: settings.timeout })
  await popup.getByRole('button', { name: `Thg ${target.month}`, exact: true }).click({ timeout: settings.timeout })
  await expectHeader(target.year, target.month)
}

/** The day cell of `iso` in the month grid (the month must already be shown). */
async function dayCell(popup: Locator, iso: string, settings: DatePickerSettings): Promise<Locator> {
  const { day } = parseIso(iso)
  // The grid is always 42 day buttons whose accessible name is the day number; no other button of the popover has a numeric name.
  const cells = popup.getByRole('button', { name: /^\d{1,2}$/ })
  await expect(cells, 'the month grid must have 42 days').toHaveCount(42, { timeout: settings.timeout })
  const cell = cells.nth(gridIndex(iso)) // grid-index: computed from the calendar, not guessed
  await expect(cell, `grid position of ${iso} must hold day ${day}`).toHaveText(String(day), { timeout: settings.timeout })
  return cell
}

/** Pick `iso` and prove the trigger shows it. Fails (and leaves the value untouched) when that day is disabled. */
export async function pickDate(trigger: Locator, iso: string, settings: DatePickerSettings = {}): Promise<void> {
  const popup = await openPopover(trigger, settings)
  await showMonthOf(popup, iso, settings)
  const cell = await dayCell(popup, iso, settings)
  if (await cell.isDisabled()) {
    await closePopover(trigger, settings)
    throw new Error(`${displayDate(iso)} is disabled in the date picker (outside its allowed range) and cannot be chosen.`)
  }
  await cell.click({ timeout: settings.timeout })
  await expect(trigger, 'the date picker popover must close after choosing').toHaveAttribute('aria-expanded', 'false', { timeout: settings.timeout })
  await expect(trigger, `the date picker must now show ${displayDate(iso)}`).toContainText(displayDate(iso), { timeout: settings.timeout })
}

/** Assert that `iso` is shown as disabled by the picker (opens, inspects, closes; the value is not changed). */
export async function expectDateDisabled(trigger: Locator, iso: string, settings: DatePickerSettings = {}): Promise<void> {
  const popup = await openPopover(trigger, settings)
  try {
    await showMonthOf(popup, iso, settings)
    await expect(await dayCell(popup, iso, settings), `${displayDate(iso)} must be disabled`).toBeDisabled({ timeout: settings.timeout })
  } finally {
    await closePopover(trigger, settings)
  }
}

/** Assert that `iso` is offered (enabled) by the picker (opens, inspects, closes; the value is not changed). */
export async function expectDateEnabled(trigger: Locator, iso: string, settings: DatePickerSettings = {}): Promise<void> {
  const popup = await openPopover(trigger, settings)
  try {
    await showMonthOf(popup, iso, settings)
    await expect(await dayCell(popup, iso, settings), `${displayDate(iso)} must be enabled`).toBeEnabled({ timeout: settings.timeout })
  } finally {
    await closePopover(trigger, settings)
  }
}

/** Assert the picker shows `iso` (as `dd/mm/yyyy`), or the placeholder when `iso` is `''`. */
export async function expectDateValue(trigger: Locator, iso: string, settings: DatePickerSettings = {}): Promise<void> {
  if (iso === '') {
    await expect(trigger).toContainText('dd/mm/yyyy', { timeout: settings.timeout })
    return
  }
  await expect(trigger).toContainText(displayDate(iso), { timeout: settings.timeout })
}

/** Clear an optional date through the picker's own "Xóa ngày" control and prove the placeholder is back. */
export async function clearDate(trigger: Locator, settings: DatePickerSettings = {}): Promise<void> {
  await trigger.getByRole('button', { name: 'Xóa ngày' }).click({ timeout: settings.timeout })
  await expectDateValue(trigger, '', settings)
}
