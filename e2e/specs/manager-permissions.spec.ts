import { expect, test } from '@playwright/test'
import { loginViaUi, SEEDED_ACCOUNTS } from '../helpers/auth.ts'
import { requireDisposableStack } from '../helpers/write-guard.ts'

test('manager reviews permission changes, cancels, saves and restores defaults', async ({ page, request }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/permissions')
  await page.getByRole('tab', { name: /^Đào tạo/ }).click()
  const core = page.getByRole('row', { name: /Điểm danh, ghi kết quả lớp mình/ })
  await expect(core.getByTitle('Quyền lõi hệ thống, không thể tắt').first()).toBeVisible()
  await expect(core.getByRole('switch')).toHaveCount(0)
  await page.getByRole('tab', { name: /^Báo cáo/ }).click()
  const permission = page.getByRole('switch', { name: /Xem báo cáo lớp và điểm danh · Huấn luyện viên/ })
  const before = await permission.isChecked()
  await permission.focus()
  await permission.press('Space')
  await page.getByRole('button', { name: /^Xem & lưu/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(/Xem báo cáo lớp và điểm danh/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Quay lại' }).click()
  await page.getByRole('button', { name: 'Hủy thay đổi' }).click()
  await expect(permission).toBeChecked({ checked: before })

  // Only mutate permissions against an explicitly provisioned, disposable demo database.
  if (process.env.SCMS_PERMISSIONS_E2E_DISPOSABLE !== '1') return
  // The flag only opts in; ownership of the database is proven by the guard (fails closed on any other stack).
  await requireDisposableStack(request)
  await expect(permission).not.toBeChecked()
  await permission.focus()
  await permission.press('Space')
  await page.getByRole('button', { name: /^Xem & lưu/ }).click()
  await dialog.getByRole('button', { name: 'Xác nhận' }).click()
  await expect(page.getByText('Đã cập nhật phân quyền.', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('tab', { name: /^Báo cáo/ }).click()
  await expect(permission).toBeChecked()

  await page.getByRole('button', { name: 'Khôi phục mặc định' }).click()
  await dialog.getByRole('button', { name: 'Huấn luyện viên' }).click()
  await dialog.getByRole('button', { name: 'Xác nhận' }).click()
  await expect(page.getByText('Đã khôi phục quyền mặc định.', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('tab', { name: /^Báo cáo/ }).click()
  await expect(permission).not.toBeChecked()
})

test('retry sends only the role whose save failed', async ({ page }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/permissions')
  let coachWrites = 0
  let receptionWrites = 0
  await page.route('**/api/permissions/roles/COACH', async (route) => {
    coachWrites++
    await route.fulfill({ json: { changed: true, message: 'OK' } })
  })
  await page.route('**/api/permissions/roles/RECEPTIONIST', async (route) => {
    receptionWrites++
    await route.fulfill(receptionWrites === 1
      ? { status: 503, json: { message: 'Vui lòng thử lại.' } }
      : { json: { changed: true, message: 'OK' } })
  })
  for (const [tab, name] of [[/^Báo cáo/, /Xem báo cáo lớp và điểm danh · Huấn luyện viên/], [/^Thành viên/, /Sửa hồ sơ Học viên · Lễ tân/]]) {
    await page.getByRole('tab', { name: tab }).click()
    await page.getByRole('switch', { name }).press('Space')
  }
  await page.getByRole('button', { name: /^Xem & lưu/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Xác nhận' }).click()
  await expect(dialog.getByText('Đã lưu quyền của Huấn luyện viên.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Xác nhận' }).click()
  await expect(dialog).not.toBeVisible()
  expect(coachWrites).toBe(1)
  expect(receptionWrites).toBe(2)
})
