import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test.describe('Coach AI recommendation page', () => {
  test('shows the three steps and the request form before any result is open', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')

    const steps = page.getByRole('list', { name: 'Các bước gợi ý bài tập' })
    await expect(steps).toBeVisible()
    await expect(steps.getByRole('listitem')).toHaveCount(3)
    await expect(steps.getByText('Gửi yêu cầu')).toBeVisible()
    await expect(steps.getByText('Duyệt gợi ý')).toBeVisible()
    await expect(steps.getByText('Đưa vào kế hoạch')).toBeVisible()
    await expect(steps.locator('[aria-current="step"]')).toHaveCount(1)
    await expect(page.getByRole('button', { name: /GỬI YÊU CẦU GỢI Ý AI/ })).toBeVisible()
    expect(pageErrors).toEqual([])
  })
})
