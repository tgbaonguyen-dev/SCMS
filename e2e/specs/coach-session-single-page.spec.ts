import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test('coach session workspace offers attendance, results and messages as buttons that open dialogs', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/sessions')
  const quick = page.getByRole('button', { name: /Chọn nhanh/ })
  if (await quick.count()) await quick.click()

  const actions = page.getByRole('list', { name: 'Việc cần làm trong buổi học' })
  await expect(actions).toBeVisible()
  await expect(actions.getByRole('listitem')).toHaveCount(3)
  // Nothing is stacked on the page itself: each part opens only when its button is pressed.
  await expect(page.getByRole('heading', { name: /^Điểm danh buổi học/ })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: /^[123]\./ })).toHaveCount(0)

  const panels: [RegExp, RegExp][] = [
    [/^(Xem )?[Đđ]iểm danh$/, /^Điểm danh buổi học/],
    [/^Ghi kết quả$/, /^Ghi kết quả từng học viên/],
    [/^(Xem & gửi|Xem tin nhắn)$/, /^Tin nhắn & Bài tập về nhà của lớp/],
  ]
  for (const [button, heading] of panels) {
    await actions.getByRole('button', { name: button }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: heading })).toBeVisible()
    await dialog.getByRole('button', { name: 'Đóng hộp thoại' }).click()
    await expect(dialog).toHaveCount(0)
  }
  expect(pageErrors).toEqual([])
})
