import { expect, test, type Page } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

// Opening a detail dialog changes nothing: the specs only read.
async function firstCard(page: Page) {
  const cards = page.getByRole('group', { name: /Lịch (học|dạy)/ }).first().locator('button[aria-label][title]')
  await expect(cards.first()).toBeVisible({ timeout: 15_000 }).catch(() => undefined)
  return cards
}

test('a member week card shows only the time and class, and opens the session detail', async ({ page }) => {
  const errors = trackPageErrors(page)
  await loginCached(page, SEEDED_ACCOUNTS.member)
  await page.goto('/member/schedule')
  const cards = await firstCard(page)
  test.skip(await cards.count() === 0, 'the member has no session this week')
  const card = cards.first()
  // Room and coach are read in the dialog, not on the card.
  const label = await card.getAttribute('aria-label') ?? ''
  const room = label.split(' · ')[2]
  if (room) await expect(card).not.toContainText(room)
  await card.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Phòng tập')).toBeVisible()
  await expect(dialog.getByText('Huấn luyện viên')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Lớp của tôi' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(errors).toEqual([])
})

test('a coach week card opens the session detail before the workspace', async ({ page }) => {
  const errors = trackPageErrors(page)
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/schedule')
  const cards = await firstCard(page)
  test.skip(await cards.count() === 0, 'the coach has no session this week')
  await cards.first().click()
  const dialog = page.getByRole('dialog')
  await expect(page).toHaveURL(/\/coach\/schedule$/)
  await expect(dialog.getByText('Phòng tập')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Xem lớp' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Mở buổi học' })).toBeVisible()
  expect(errors).toEqual([])
})
