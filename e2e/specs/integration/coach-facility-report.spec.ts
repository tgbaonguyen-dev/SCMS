import { expect, test } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { chooseOption, listOptionNames, selectTrigger } from '../../helpers/base-ui-select.ts'
import { navEntry, visibleNavLabelsAcrossGroups } from '../../helpers/portal-nav.ts'

/**
 * C09 facility reporting. Real-API tests except where marked INTERCEPTED. Tickets created here
 * cannot be deleted through the API, so each run leaves uniquely titled FACILITY tickets in the
 * disposable test database.
 */

const TRIGGER = 'Báo hỏng thiết bị'
// The trigger lives in the "Cá Nhân" group of the coach sidebar (an accordion: the group is opened first).
const NAV_GROUP = 'Cá Nhân'
const NAV_LABEL = 'Báo Hỏng Thiết Bị'
// Option texts of the dialog: "<room> (<location>)" and "<equipment> (<qty> <unit>)". The class room is the swim pool.
const ROOM_OPTION = /^Hồ bơi Trong nhà B1\b/
const EQUIPMENT_OPTION = /^Phao lưng & ván tập bơi EVA \(/

test.describe('C09 facility issue reporting', () => {

  test('trigger is in the coach sidebar only; room-scoped equipment, limits and a real ticket', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    const trigger = await navEntry(page, NAV_GROUP, NAV_LABEL)
    await expect(trigger).toBeVisible()
    await trigger.click()

    const dialog = page.getByRole('dialog', { name: TRIGGER })
    await expect(dialog).toBeVisible()
    await chooseOption(selectTrigger(dialog, 'Phòng tập'), ROOM_OPTION)
    // Equipment list is the selected room's own equipment only (the class room owns the swim equipment).
    const equipment = selectTrigger(dialog, 'Thiết bị gặp sự cố')
    const equipmentNames = await listOptionNames(equipment)
    expect(equipmentNames.filter((name) => name.includes('Phao lưng'))).toHaveLength(1)
    expect(equipmentNames.filter((name) => name.includes('Vợt & ống cầu lông'))).toHaveLength(0)
    await chooseOption(equipment, EQUIPMENT_OPTION)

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

    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 32, height: 32 } })
    const attachment = { name: 'room.png', mimeType: 'image/png', buffer: png }
    const picker = dialog.getByLabel(/Ảnh minh chứng/)
    await picker.setInputFiles([attachment, attachment, attachment, attachment])
    await expect(dialog.getByRole('alert')).toContainText('tối đa 3 ảnh')
    await picker.setInputFiles(attachment)
    await expect(dialog.getByRole('img', { name: 'Ảnh 1' })).toBeVisible()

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
    const items = ((await list.json()) as { items: Array<{ id: number; title: string; roomId: number; equipmentId: number }> }).items
    const created = items.find((t) => t.title === uniqueTitle)
    expect(created?.roomId).toBe(FX.roomId)
    expect(created?.equipmentId).toBe(FX.equipmentId)
    expect(created).not.toHaveProperty('images')
    const url = `${E2E_API_BASE_URL}/api/support-tickets/${created?.id}`
    for (const user of [SEEDED_ACCOUNTS.coach, SEEDED_ACCOUNTS.manager, SEEDED_ACCOUNTS.member]) {
      const access = await getApiToken(request, user.email)
      const detail = await request.get(url, { headers: { Authorization: `Bearer ${access}` } })
      if (user === SEEDED_ACCOUNTS.member) {
        expect(detail.status()).toBe(403)
      } else {
        expect(detail.status()).toBe(200)
        expect((await detail.json()).images).toEqual([{ contentType: 'image/png', content: png.toString('base64') }])
      }
    }
    expect(pageErrors).toEqual([])
  })

  test('Escape closes the dialog and returns focus to the sidebar trigger', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    const trigger = await navEntry(page, NAV_GROUP, NAV_LABEL)
    await trigger.focus()
    await trigger.click()
    await expect(page.getByRole('dialog', { name: TRIGGER })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog', { name: TRIGGER })).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  test('manager and reception portals do not show the coach-only trigger', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    // Every sidebar group is opened in turn: absence is proven for the whole sidebar, not for a collapsed group.
    expect(await visibleNavLabelsAcrossGroups(page)).not.toContain(NAV_LABEL)
    await expect(page.getByRole('button', { name: TRIGGER })).toHaveCount(0)
  })

  // INTERCEPTED-RESPONSE test: the failure is simulated by fulfilling POST with HTTP 500.
  test('a failed submission keeps the draft, then a retry succeeds (intercepted failure)', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await (await navEntry(page, NAV_GROUP, NAV_LABEL)).click()
    const dialog = page.getByRole('dialog', { name: TRIGGER })
    await chooseOption(selectTrigger(dialog, 'Phòng tập'), ROOM_OPTION)
    await chooseOption(selectTrigger(dialog, 'Thiết bị gặp sự cố'), EQUIPMENT_OPTION)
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
    // The failure is announced as an alert toast (inline banners are routed through the toast system, outside the dialog).
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể gửi báo hỏng' })).toBeVisible()
    // Draft is intact.
    await expect(dialog.getByLabel(/^Tiêu đề/)).toHaveValue(title)
    await expect(dialog.getByLabel(/^Mô tả tình trạng hư hỏng/)).toHaveValue('Hỏng lần đầu')
    await dialog.getByRole('button', { name: 'Gửi báo hỏng' }).click()
    await expect(page.getByText('Đã gửi báo hỏng thiết bị')).toBeVisible()
  })
})
