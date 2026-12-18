import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test.describe('Manager class table', () => {
  for (const width of [1280, 1440, 1920]) {
    test(`shows the summary columns without scrolling or secondary text at ${width}px`, async ({ page, request }) => {
      test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
      const pageErrors = trackPageErrors(page)
      await page.setViewportSize({ width, height: 900 })

      await loginViaUi(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/manager/classes')

      const table = page.getByRole('table', { name: 'Danh sách lớp học' }).or(page.locator('table').first())
      await expect(table.getByRole('columnheader', { name: 'Thao tác' })).toBeInViewport()
      for (const header of ['Lớp học', 'Huấn luyện viên', 'Sĩ số', 'Trạng thái']) {
        await expect(table.getByRole('columnheader', { name: header })).toBeVisible()
      }
      for (const header of ['Giờ bắt đầu', 'Giờ kết thúc']) {
        await expect(table.getByRole('columnheader', { name: header })).toHaveCount(0)
      }
      const region = page.getByRole('region', { name: 'Danh sách lớp học' })
      const overflow = await region.evaluate((node) => node.scrollWidth - node.clientWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      const firstRow = table.getByRole('row').nth(1)
      await expect(firstRow.getByRole('button', { name: /^Chi tiết lớp / })).toBeInViewport()
      // Course, room, price and class hours live on the detail page, not in the list row.
      await expect(firstRow.locator('.text-xs.text-text-muted')).toHaveCount(0)
      expect(pageErrors).toEqual([])
    })
  }
})
