import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { sortHeader } from '../helpers/table-sort.ts'

test.describe('Coach sent support tickets', () => {
  test('coach opens the sent tickets page from the sidebar', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/support')

    await expect(page.getByRole('heading', { name: 'Phiếu Đã Gửi' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Lọc theo trạng thái phiếu' })).toBeVisible()
    await expect(page.getByRole('searchbox', { name: 'Tìm phiếu' })).toBeVisible()
    // The search bar is the top line of the toolbar, above the status filter.
    const searchBox = await page.getByRole('searchbox', { name: 'Tìm phiếu' }).boundingBox()
    const statusBox = await page.getByRole('group', { name: 'Lọc theo trạng thái phiếu' }).boundingBox()
    expect(searchBox!.y).toBeLessThan(statusBox!.y)
    // A Coach can only file facility-damage tickets, so there is no ticket-type filter.
    await expect(page.getByRole('combobox', { name: 'Lọc theo loại phiếu' })).toHaveCount(0)
    await expect(sortHeader(page, 'Gửi lúc')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Phiếu Đã Gửi' }).or(page.getByRole('button', { name: 'Phiếu Đã Gửi' })).first()).toBeVisible()
    const detail = page.getByRole('button', { name: /^Xem phiếu / })
    await expect(detail.first().or(page.getByText('Bạn chưa gửi phiếu nào.'))).toBeVisible()
    if (await detail.count()) {
      await detail.first().click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByText('Nội dung yêu cầu')).toBeVisible()
      await dialog.getByRole('button', { name: /Đóng|Close/i }).first().click()
      await expect(dialog).toHaveCount(0)
    }
    expect(pageErrors).toEqual([])
  })
})
