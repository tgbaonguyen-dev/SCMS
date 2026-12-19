import { expect, test } from '@playwright/test'
import { isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { sortBy, sortHeader, sortHeaderCell, visibleSortControl } from '../helpers/table-sort.ts'

// Every searchable manager and coach list has the same toolbar: search with an icon, filters and "Xóa bộ lọc".
// A table sorts by clicking its column headers; a card list (and a phone) keeps the sort dropdown.
const managerLists: { path: string; search: string; statusGroup?: string; statusSelect?: boolean }[] = [
  { path: '/manager/sports', statusGroup: 'Trạng thái môn học', search: 'Tìm môn học' },
  { path: '/manager/plans', statusGroup: 'Trạng thái gói', search: 'Tìm gói thành viên' },
  { path: '/manager/courses', statusGroup: 'Trạng thái khóa học', search: 'Tìm khóa học' },
  { path: '/manager/rooms', statusGroup: 'Trạng thái phòng', search: 'Tìm phòng' },
  { path: '/manager/equipment', search: 'Tìm thiết bị' },
  { path: '/manager/staff', statusGroup: 'Trạng thái nhân sự', search: 'Tìm nhân sự' },
  { path: '/manager/members', statusGroup: 'Trạng thái tài khoản', search: 'Tìm thành viên' },
  { path: '/manager/classes', statusGroup: 'Lọc theo trạng thái lớp', statusSelect: true, search: 'Tìm lớp' },
  { path: '/manager/holidays', search: 'Tìm ngày nghỉ lễ' },
  { path: '/manager/room-closures', statusGroup: 'Trạng thái lịch khóa', statusSelect: true, search: 'Tìm lịch khóa phòng' },
]

test('manager lists share one search and sort toolbar', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  for (const list of managerLists) {
    await page.goto(list.path)
    await expect(page.getByRole('searchbox', { name: list.search })).toBeVisible({ timeout: 10000 })
    await expect(visibleSortControl(page), list.path).toBeVisible()
    // Every filter has a visible name. A short status list is a set of buttons, a long one opens as a dropdown.
    if (list.statusGroup) {
      await expect(page.getByText('Trạng thái', { exact: true }).or(page.getByText('Tài khoản', { exact: true })).first(), list.path).toBeVisible()
      if (list.statusSelect) {
        await expect(page.getByRole('combobox', { name: list.statusGroup }), list.path).toBeVisible()
      } else {
        const group = page.getByRole('group', { name: list.statusGroup })
        await expect(group.getByRole('button', { name: 'Tất cả', exact: true }), list.path).toBeVisible()
        expect(await group.getByRole('button').count(), list.path).toBeGreaterThan(2)
      }
    }
    // "Xóa bộ lọc" is disabled while nothing is filtered, and the search box clears itself with its own button.
    const clear = page.getByRole('button', { name: 'Xóa bộ lọc' }).first() // the toolbar's, before any empty-table one
    await expect(clear, list.path).toBeDisabled()
    await page.getByRole('searchbox', { name: list.search }).fill('zzz')
    await expect(clear, list.path).toBeEnabled()
    await page.getByRole('button', { name: 'Xóa nội dung tìm kiếm' }).click()
    await expect(page.getByRole('searchbox', { name: list.search }), list.path).toHaveValue('')
    await expect(clear, list.path).toBeDisabled()
    // Searching happens while typing, with no separate submit button.
    await expect(page.getByRole('button', { name: 'Tìm', exact: true }), list.path).toHaveCount(0)
  }
  expect(pageErrors).toEqual([])
})

test('coach class list searches while typing and can be sorted', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  await loginViaUi(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/classes')
  await expect(page.getByRole('searchbox', { name: 'Tìm lớp', exact: true })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('combobox', { name: 'Sắp xếp' })).toBeHidden()
  await sortBy(page, 'Lớp học', 'desc')
  await expect(sortHeaderCell(page, 'Lớp học')).toHaveAttribute('aria-sort', 'descending')
})

// Sorting is done on the table itself: the first click sorts a column, the second reverses it, the third returns
// to the list's default order. The sort dropdown is only kept on a phone, where the header row is cramped.
test('a list table sorts by clicking its column headers, and a phone keeps the dropdown', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/staff')
  const email = sortHeaderCell(page, 'Email')
  await expect(sortHeader(page, 'Email')).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('combobox', { name: 'Sắp xếp' })).toBeHidden()
  // Status and actions are not sortable columns.
  await expect(sortHeader(page, 'Trạng thái')).toHaveCount(0)
  await expect(sortHeader(page, 'Thao tác')).toHaveCount(0)

  const rows = page.locator('tbody tr')
  await expect(email).toHaveAttribute('aria-sort', 'none')
  await sortHeader(page, 'Email').click()
  await expect(email).toHaveAttribute('aria-sort', 'ascending')
  const ascendingFirst = await rows.first().innerText()
  await sortHeader(page, 'Email').click()
  await expect(email).toHaveAttribute('aria-sort', 'descending')
  if (await rows.count() > 1) await expect(rows.first()).not.toHaveText(ascendingFirst)
  await sortHeader(page, 'Email').click()
  await expect(email).toHaveAttribute('aria-sort', 'none')

  // Sorting by a column is a filter state that "Xóa bộ lọc" clears.
  await sortHeader(page, 'Email').click()
  const clear = page.getByRole('button', { name: 'Xóa bộ lọc' }).first()
  await expect(clear).toBeEnabled()
  await clear.click()
  await expect(email).toHaveAttribute('aria-sort', 'none')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('combobox', { name: 'Sắp xếp' })).toBeVisible()
  expect(pageErrors).toEqual([])
})

// On a 1280px laptop every manager list fits its table without a horizontal scrollbar: the sticky actions column
// would otherwise cover the status column.
test('manager list tables fit a 1280px screen without scrolling sideways', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  await page.setViewportSize({ width: 1280, height: 900 })
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  for (const list of managerLists) {
    await page.goto(list.path)
    await expect(page.getByRole('searchbox', { name: list.search })).toBeVisible({ timeout: 10000 })
    const region = page.locator('[role=region]:has(> table)').first()
    await expect(region.locator('tbody tr').first(), list.path).toBeVisible()
    await expect(region.getByRole('status')).toHaveCount(0)
    const overflow = await region.evaluate((element) => element.scrollWidth - element.clientWidth)
    expect(overflow, list.path).toBeLessThanOrEqual(0)
  }
})

// The three schedules (Manager, Coach, Member) share the navigator, the view switch and one search box.
test('schedules of every role share the same search and list toolbar', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
  const pageErrors = trackPageErrors(page)
  const roles = [
    { account: SEEDED_ACCOUNTS.manager, path: '/manager/schedule' },
    { account: SEEDED_ACCOUNTS.coach, path: '/coach/schedule' },
    { account: SEEDED_ACCOUNTS.member, path: '/member/schedule' },
  ]
  for (const role of roles) {
    await page.context().clearCookies()
    await page.goto('/')
    await loginViaUi(page, role.account)
    await page.goto(role.path)
    await expect(page.getByRole('button', { name: 'Tuần trước' }), role.path).toBeVisible({ timeout: 10000 })
    await expect(page.getByLabel('Đi tới ngày'), role.path).toBeVisible()
    await expect(page.getByRole('searchbox', { name: 'Tìm buổi học trên lịch' }), role.path).toBeVisible()
    await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
    await expect(page.getByRole('searchbox', { name: 'Tìm buổi học', exact: true }), role.path).toBeVisible()
    await expect(visibleSortControl(page), role.path).toBeVisible()
  }
  expect(pageErrors).toEqual([])
})
