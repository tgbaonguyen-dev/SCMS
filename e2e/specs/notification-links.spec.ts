import { expect, test, type Page } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

type Mock = { id: number; eventType: string; title: string; link: string | null }

// Notifications are mocked and marking them read is stubbed, so the spec writes nothing.
async function mockNotifications(page: Page, rows: Mock[]) {
  const items = rows.map(row => ({
    ...row, content: `Nội dung ${row.id}`, isRead: false, readAt: null, createdAt: new Date().toISOString(),
  }))
  await page.route('**/api/notifications/me?*', route => route.fulfill({
    json: { unreadCount: items.length, items, page: 1, pageSize: 20, totalCount: items.length },
  }))
  await page.route('**/api/notifications/*/read', route => route.fulfill({ status: 204, body: '' }))
}

const open = (page: Page, title: string) => page.getByRole('listitem').filter({ hasText: title }).first()

test('a coach ticket reply opens the coach ticket page instead of staying on the notification list', async ({ page }) => {
  const errors = trackPageErrors(page)
  await mockNotifications(page, [
    { id: 1, eventType: 'TICKET_REPLIED', title: 'Phiếu hỗ trợ HT-4242 có phản hồi mới', link: '/notifications' },
  ])
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/notifications')
  await open(page, 'HT-4242').click()
  await expect(page).toHaveURL(/\/coach\/support\?ticket=4242$/)
  expect(errors).toEqual([])
})

test('a notification without a link falls back to the page for its event type', async ({ page }) => {
  await mockNotifications(page, [
    { id: 2, eventType: 'AI_RECOMMENDATION_DONE', title: 'Gợi ý AI sẵn sàng', link: null },
  ])
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/notifications')
  await open(page, 'Gợi ý AI sẵn sàng').click()
  await expect(page).toHaveURL(/\/coach\/ai-recommendations$/)
})

test('a link into another role portal is replaced by the recipient page', async ({ page }) => {
  await mockNotifications(page, [
    { id: 3, eventType: 'PAYMENT_REVIEW', title: 'Giao dịch cần đối soát', link: '/reception/needs-action' },
  ])
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/notifications')
  await open(page, 'Giao dịch cần đối soát').click()
  await expect(page).toHaveURL(/\/manager\/needs-action$/)
})

test('a notification with nowhere to go shows no open button and stays on the list', async ({ page }) => {
  await mockNotifications(page, [
    { id: 4, eventType: 'SYSTEM', title: 'Bảo trì hệ thống', link: null },
  ])
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/notifications')
  const row = open(page, 'Bảo trì hệ thống')
  await expect(row.getByRole('button', { name: 'Xem chi tiết' })).toHaveCount(0)
  await row.click()
  await expect(page).toHaveURL(/\/notifications$/)
})

test('the bell opens the same target as the list and labels new event types', async ({ page }) => {
  await mockNotifications(page, [
    { id: 5, eventType: 'TICKET_UPDATED', title: 'Phiếu hỗ trợ HT-77 đã chuyển trạng thái', link: '/notifications' },
  ])
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach')
  await page.getByRole('button', { name: 'Thông báo' }).click()
  await page.getByRole('menuitem', { name: /HT-77/ }).click()
  await expect(page).toHaveURL(/\/coach\/support\?ticket=77$/)
  await page.goto('/notifications')
  await expect(open(page, 'HT-77')).toContainText('Cập nhật phiếu hỗ trợ')
})
