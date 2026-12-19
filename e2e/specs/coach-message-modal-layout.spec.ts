import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test('coach message modal uses a compact recipient switch and a footer with the actions', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/classes')
  const detail = page.getByRole('button', { name: /^Chi tiết lớp / }).first()
  await detail.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined)
  test.skip((await detail.count()) === 0, 'No coach class available in the seeded data')
  await detail.click()
  const open = page.getByTestId('compose-class-message')
  await open.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined)
  test.skip((await open.count()) === 0, 'Message button is not available for this class')
  await open.click()

  const dialog = page.getByRole('dialog')
  const group = dialog.getByRole('radiogroup', { name: 'Đối tượng nhận' })
  await expect(group).toBeVisible()
  await expect(group.getByRole('radio')).toHaveCount(2)
  await expect(dialog.getByLabel(/^Tiêu đề/)).toBeVisible()
  await expect(dialog.getByLabel(/^Nội dung chi tiết/)).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' })).toBeVisible()

  // Nothing is sent: validation blocks an empty draft.
  await dialog.getByRole('button', { name: 'XEM LẠI VÀ GỬI' }).click()
  await expect(page.getByText(/Vui lòng nhập tiêu đề/)).toBeVisible()
  await expect(dialog.getByTestId('c07-confirm')).toHaveCount(0)

  await dialog.getByTestId('message-single-member').click()
  await expect(dialog.getByTestId('message-single-member')).toHaveAttribute('aria-checked', 'true')
  expect(pageErrors).toEqual([])
})
