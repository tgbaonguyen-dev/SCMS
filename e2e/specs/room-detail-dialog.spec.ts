import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test('room detail shows the photos first, then equipment and closures in tabs', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/rooms')
  const open = page.getByRole('button', { name: /^Chi tiết phòng / }).first()
  await open.waitFor({ state: 'visible', timeout: 10000 }).catch(() => undefined)
  test.skip((await open.count()) === 0, 'No room available in the seeded data')
  await open.click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('group', { name: /^Ảnh của / }).or(dialog.getByText('Chưa có ảnh').first())).toBeVisible({ timeout: 10000 })
  await expect(dialog.getByText('Sức chứa', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^Thiết bị \(\d+\)/ })).toBeVisible()
  await dialog.getByRole('button', { name: /^Lịch khóa \(\d+\)/ }).click()
  await expect(dialog.getByText('Quản lý lịch khóa tại mục Khóa phòng.')).toBeVisible()
  await dialog.getByRole('button', { name: /^Thiết bị \(\d+\)/ }).click()
  await expect(dialog.getByRole('heading', { name: 'Thêm thiết bị' })).toBeVisible()

  // A photo opens large; with several photos the arrows and the keyboard move between them.
  const zoom = dialog.getByRole('button', { name: /^Xem ảnh lớn / })
  if (await zoom.count()) {
    await zoom.click()
    await expect(page.getByRole('dialog').filter({ has: page.getByRole('img') }).last()).toBeVisible()
    await page.keyboard.press('Escape')
  }
  expect(pageErrors).toEqual([])
})
