import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test('coach session workspace shows attendance, results and messages on one page without steps', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/sessions')
  const quick = page.getByRole('button', { name: /Chọn nhanh/ })
  if (await quick.count()) await quick.click()

  await expect(page.getByRole('heading', { name: /^Điểm danh buổi học/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Ghi kết quả từng học viên/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Tin nhắn & Bài tập về nhà của lớp/ })).toBeVisible()
  await expect(page.getByRole('tab', { name: /^[123]\./ })).toHaveCount(0)
  await expect(page.getByText(/Tiếp sang Bước/)).toHaveCount(0)
  expect(pageErrors).toEqual([])
})
