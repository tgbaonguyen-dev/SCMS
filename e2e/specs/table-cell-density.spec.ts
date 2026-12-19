import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { sortHeader } from '../helpers/table-sort.ts'

// Table cells hold one line of content. Secondary details live in their own column or in the detail dialog.
const pages = {
  manager: [
    '/manager/members', '/manager/staff', '/manager/sports', '/manager/equipment', '/manager/courses',
    '/manager/rooms', '/manager/room-closures', '/manager/classes', '/manager/reviews', '/manager/transactions',
    '/manager/needs-action', '/manager/audit-logs',
  ],
  coach: ['/coach/classes', '/coach/plans', '/coach/support'],
} as const

for (const [role, paths] of Object.entries(pages)) {
  test(`${role} table cells keep one line of content`, async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)
    await page.setViewportSize({ width: 1600, height: 900 })
    await loginViaUi(page, SEEDED_ACCOUNTS[role as keyof typeof SEEDED_ACCOUNTS])
    for (const path of paths) {
      await page.goto(path)
      await expect(page.getByRole('heading').first()).toBeVisible()
      await page.waitForTimeout(1200)
      const stacked = await page.evaluate(() => [...document.querySelectorAll('tbody td, tbody th')]
        .filter((cell) => !cell.querySelector('button, details, img, svg, input, select, [role="radiogroup"]'))
        .map((cell) => (cell as HTMLElement).innerText.trim())
        .filter((text) => text.includes('\n'))
        .slice(0, 5))
      expect(stacked, `${path} has stacked cell text`).toEqual([])
      const textActions = await page.evaluate(() => [...document.querySelectorAll('tbody tr')]
        .filter((row) => row.children.length >= 3)
        .flatMap((row) => [...(row.lastElementChild?.querySelectorAll('button') ?? [])])
        .map((button) => (button as HTMLElement).innerText.trim())
        .filter((text) => /^(Chi tiết|Xem|Hồ sơ|Sửa|Xóa)/.test(text))
        .slice(0, 5))
      expect(textActions, `${path} has text buttons in the action column`).toEqual([])
    }
    expect(pageErrors).toEqual([])
  })
}

test('reconciliation and refund tables keep long text in dialogs, and table thumbnails open the full image', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)

  await page.goto('/manager/sports')
  const zoom = page.getByRole('button', { name: /^Xem ảnh lớn: / }).first()
  await expect(page.getByRole('heading', { name: 'Môn Học' })).toBeVisible()
  if (await zoom.count()) {
    await zoom.click()
    await expect(page.getByRole('dialog').getByRole('img')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng hộp thoại' }).click()
  }

  await page.goto('/manager/needs-action')
  const queue = page.getByRole('region', { name: 'Hàng đợi đối soát' })
  await expect(queue.getByRole('columnheader', { name: 'Lý do' })).toHaveCount(0)
  await expect(queue.getByRole('columnheader', { name: 'Nội dung' })).toHaveCount(0)
  const detailButton = queue.getByRole('button', { name: /^Chi tiết đối soát / }).first()
  if (await detailButton.count()) {
    await detailButton.click()
    await expect(page.getByRole('dialog').getByText('Lý do')).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng hộp thoại' }).click()
  }

  await page.goto('/manager/transactions')
  const history = page.getByRole('region', { name: 'Lịch sử hoàn tiền' })
  await expect(history.getByRole('searchbox', { name: 'Tìm khoản hoàn tiền' })).toBeVisible()
  await expect(sortHeader(history, 'Ngày chuyển tiền')).toBeVisible()
  expect(pageErrors).toEqual([])
})

test('detail and workspace pages have no page-level back buttons', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  for (const path of ['/manager/classes/new', '/manager/classes/3']) {
    await page.goto(path)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(page.getByRole('main').getByRole('button', { name: /^(Quay lại|←)/ }), path).toHaveCount(0)
  }
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await loginViaUi(page, SEEDED_ACCOUNTS.coach)
  for (const path of ['/coach/classes', '/coach/sessions']) {
    await page.goto(path)
    await expect(page.getByRole('heading').first()).toBeVisible()
    await expect(page.getByRole('main').getByRole('button', { name: /^(Quay lại|←)/ }), path).toHaveCount(0)
  }
})

test('view-detail content opens in dialogs, not inline expanders', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  for (const path of ['/manager/reviews', '/manager/plans', '/manager/courses', '/manager/room-closures', '/manager/holidays']) {
    await page.goto(path)
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 10000 })
    await expect(page.locator('details')).toHaveCount(0)
  }
})
