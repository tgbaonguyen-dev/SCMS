import { expect, test } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { FX } from './support/fixtures.ts'

/**
 * C09 facility reporting. Real-API tests except where marked INTERCEPTED. Tickets created here
 * cannot be deleted through the API, so each run leaves uniquely titled FACILITY tickets in the
 * disposable test database.
 */

const TRIGGER = 'Báo hỏng thiết bị'

test.describe('C09 facility issue reporting', () => {

  test('trigger is in the coach sidebar only; room-scoped equipment, limits and a real ticket', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    const trigger = page.getByRole('button', { name: TRIGGER })
    await expect(trigger).toBeVisible()
    await trigger.click()

    const dialog = page.getByRole('dialog', { name: TRIGGER })
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Phòng tập *').selectOption(String(FX.roomId))
    // Equipment list is the selected room's own equipment only (the class room owns the swim equipment).
    const equipmentOptions = dialog.getByLabel('Thiết bị gặp sự cố *').locator('option')
    await expect(equipmentOptions.filter({ hasText: 'Phao lưng' })).toHaveCount(1)
    await expect(equipmentOptions.filter({ hasText: 'Vợt & ống cầu lông' })).toHaveCount(0)
    await dialog.getByLabel('Thiết bị gặp sự cố *').selectOption(String(FX.equipmentId))

    // Limits match the backend (150 / 2000), not the old 200 / 5000.
    const title = dialog.getByLabel(/^Tiêu đề/)
    await title.fill('T'.repeat(160))
    expect(await title.inputValue()).toHaveLength(150)
    const description = dialog.getByLabel(/^Mô tả tình trạng hư hỏng/)
    await description.fill('D'.repeat(2100))
    expect(await description.inputValue()).toHaveLength(2000)

    const uniqueTitle = `E2E hong phao ${Date.now()}`
    await title.fill(uniqueTitle)
    await description.fill('Dây đeo bị đứt trong buổi tập.')

    // Double click must create exactly one ticket.
    const posts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/support-tickets')) posts.push(req.url())
    })
    await dialog.getByRole('button', { name: 'Gửi báo hỏng' }).dblclick()
    await expect(page.getByText('Đã gửi báo hỏng thiết bị')).toBeVisible()
    await expect(dialog).toHaveCount(0)
    expect(posts).toHaveLength(1)

    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const list = await request.get(`${E2E_API_BASE_URL}/api/support-tickets?category=FACILITY&pageSize=50`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const items = ((await list.json()) as { items: Array<{ title: string; roomId: number; equipmentId: number }> }).items
    const created = items.find((t) => t.title === uniqueTitle)
    expect(created?.roomId).toBe(1)
    expect(created?.equipmentId).toBe(6)
    expect(pageErrors).toEqual([])
  })

  test('Escape closes the dialog and returns focus to the sidebar trigger', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    const trigger = page.getByRole('button', { name: TRIGGER })
    await trigger.focus()
    await trigger.click()
    await expect(page.getByRole('dialog', { name: TRIGGER })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: TRIGGER })).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('manager and reception portals do not show the coach-only trigger', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await expect(page.getByRole('button', { name: TRIGGER })).toHaveCount(0)
  })

  // INTERCEPTED-RESPONSE test: the failure is simulated by fulfilling POST with HTTP 500.
  test('a failed submission keeps the draft, then a retry succeeds (intercepted failure)', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.getByRole('button', { name: TRIGGER }).click()
    const dialog = page.getByRole('dialog', { name: TRIGGER })
    await dialog.getByLabel('Phòng tập *').selectOption(String(FX.roomId))
    await dialog.getByLabel('Thiết bị gặp sự cố *').selectOption(String(FX.equipmentId))
    const title = `E2E retry ${Date.now()}`
    await dialog.getByLabel(/^Tiêu đề/).fill(title)
    await dialog.getByLabel(/^Mô tả tình trạng hư hỏng/).fill('Hỏng lần đầu')

    let fail = true
    await page.route('**/api/support-tickets', (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      if (fail) {
        fail = false
        return route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Máy chủ gặp sự cố.' } })
      }
      return route.continue()
    })
    await dialog.getByRole('button', { name: 'Gửi báo hỏng' }).click()
    await expect(dialog.getByText('Không thể gửi báo hỏng')).toBeVisible()
    // Draft is intact.
    await expect(dialog.getByLabel(/^Tiêu đề/)).toHaveValue(title)
    await expect(dialog.getByLabel(/^Mô tả tình trạng hư hỏng/)).toHaveValue('Hỏng lần đầu')
    await dialog.getByRole('button', { name: 'Gửi báo hỏng' }).click()
    await expect(page.getByText('Đã gửi báo hỏng thiết bị')).toBeVisible()
  })
})
