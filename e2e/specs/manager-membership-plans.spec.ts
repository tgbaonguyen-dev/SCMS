import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'

test.describe('Manager membership plans', () => {
  test('plans default to a table and switch to a card grid', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/plans')

    await expect(page.getByRole('heading', { name: 'Gói Thành Viên' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Bảng' })).toHaveAttribute('aria-pressed', 'true')
    const table = page.getByRole('region', { name: 'Danh sách gói thành viên' })
    for (const header of ['Gói thành viên', 'Thời hạn', 'Giá', 'Đã bán', 'Trạng thái', 'Thao tác']) {
      await expect(table.getByRole('columnheader', { name: header })).toBeVisible()
    }
    await expect(table.getByRole('button', { name: /^Chi tiết gói / }).first()).toBeInViewport()

    await table.getByRole('button', { name: /^Chi tiết gói / }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Mô tả')).toBeVisible()
    await dialog.getByRole('button', { name: 'Đóng', exact: true }).click()

    await page.getByRole('button', { name: 'Lưới' }).click()
    await expect(table).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Lưới' })).toHaveAttribute('aria-pressed', 'true')
    expect(pageErrors).toEqual([])
  })

  test('room and class tables keep multi-value fields in the detail view', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/rooms')
    const rooms = page.getByRole('region', { name: 'Danh sách phòng dạng bảng' })
    await expect(rooms.getByRole('columnheader', { name: 'Phòng' })).toBeVisible()
    await expect(rooms.getByRole('columnheader', { name: 'Môn' })).toHaveCount(0)
    await page.goto('/manager/classes')
    const classes = page.getByRole('region', { name: 'Danh sách lớp học' })
    await expect(classes.getByRole('columnheader', { name: 'Huấn luyện viên' })).toBeVisible()
    await expect(classes.getByRole('columnheader', { name: 'Lịch học' })).toHaveCount(0)
  })
})
