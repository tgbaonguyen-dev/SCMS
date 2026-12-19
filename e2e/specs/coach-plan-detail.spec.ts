import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test.describe('Coach training plan detail', () => {
  test('the detail dialog shows a version switcher, a summary and a timeline of exercises', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/plans')
    const detail = page.getByRole('button', { name: /^Chi tiết kế hoạch / })
    await expect(detail.first().or(page.getByText(/chưa có kế hoạch/i))).toBeVisible()
    test.skip(!(await detail.count()), 'The coach has no training plan to open')

    await detail.first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('group', { name: 'Phiên bản kế hoạch' })).toBeVisible()
    await expect(dialog.getByText(/^\d+ bài tập/)).toBeVisible()
    await expect(dialog.getByText(/Đang áp dụng|Sắp áp dụng|Đã hết hạn/)).toBeVisible()
    await expect(dialog.getByRole('region', { name: 'Nội dung kế hoạch' }).locator('ol > li').first()).toBeVisible()
    // The history is no longer a separate list below the content.
    await expect(dialog.getByRole('heading', { name: /^Lịch sử phiên bản/ })).toHaveCount(0)

    // Switching to an older version marks it read-only and offers the way back.
    const older = dialog.getByRole('button', { name: /^Xem nội dung phiên bản v\d+$/ })
    if (await older.count() > 1) {
      await older.last().click()
      await expect(dialog.getByText('Phiên bản cũ, chỉ để xem')).toBeVisible()
      await dialog.getByRole('button', { name: /^Quay lại bản hiện tại/ }).click()
      await expect(dialog.getByText('Phiên bản cũ, chỉ để xem')).toHaveCount(0)
    }
    expect(pageErrors).toEqual([])
  })
})
