import { expect, type Locator } from '@playwright/test'

/**
 * The week board of the schedule screens (`WeekCalendar`, desktop). Its day columns are plain layout cells: they carry no
 * role or accessible name, so a session cannot be found "inside" a day by role any more. The day of a session is the column
 * it is drawn in: the column whose header day number lies within the horizontal extent of the session's button. This keeps
 * the check of the business meaning (a session sits on its Vietnam calendar day) and relies only on what a user sees.
 *
 * Day numbers of one week are unique (a week holds seven consecutive days), so the header is found by its two-digit text.
 */

/** Accessible names of the session buttons drawn in the column of the header day number `dayNumber` ("08"). */
export async function sessionNamesOnDay(board: Locator, dayNumber: string): Promise<string[]> {
  const header = await board.getByText(dayNumber, { exact: true }).boundingBox()
  if (!header) return []
  const centre = header.x + header.width / 2
  const names: string[] = []
  for (const button of await board.getByRole('button').all()) {
    const box = await button.boundingBox()
    if (box && centre >= box.x && centre <= box.x + box.width) {
      names.push((await button.getAttribute('aria-label')) ?? (await button.innerText()))
    }
  }
  return names
}

/** A session whose accessible name matches `name` is shown in the column of `dayNumber`. */
export async function expectSessionOnDay(board: Locator, dayNumber: string, name: RegExp): Promise<void> {
  await expect
    .poll(async () => (await sessionNamesOnDay(board, dayNumber)).some((candidate) => name.test(candidate)), {
      message: `a session matching ${name} must be in the column of day ${dayNumber}`,
    })
    .toBe(true)
}

/** No session is drawn in the column of `dayNumber` (the column itself must exist). */
export async function expectNoSessionOnDay(board: Locator, dayNumber: string): Promise<void> {
  await expect(board.getByText(dayNumber, { exact: true }), `the column of day ${dayNumber} must exist`).toBeVisible()
  await expect.poll(async () => sessionNamesOnDay(board, dayNumber), { message: `no session on day ${dayNumber}` }).toEqual([])
}
