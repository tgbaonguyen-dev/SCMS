import { expect, test } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { chooseOption, listOptionNames, selectTrigger } from '../helpers/base-ui-select.ts'

// Filters only read the schedule.
test('the center schedule filters by room and by coach with labeled fields, not a mode switch', async ({ page }) => {
  const errors = trackPageErrors(page)
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/schedule')
  await expect(page.getByRole('button', { name: 'Theo phòng' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Theo HLV' })).toHaveCount(0)
  await expect(page.getByText('Phòng', { exact: true })).toBeVisible()
  await expect(page.getByText('Huấn luyện viên', { exact: true })).toBeVisible()

  const room = selectTrigger(page, 'Lọc theo phòng')
  const rooms = (await listOptionNames(room)).filter(name => !name.startsWith('Tất cả'))
  test.skip(rooms.length === 0, 'needs at least one room')
  await chooseOption(room, rooms[0])
  await expect(page.getByRole('button', { name: 'Xóa bộ lọc' })).toBeVisible()
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
  await expect(page.getByRole('button', { name: 'Xóa bộ lọc' })).toHaveCount(0)
  expect(errors).toEqual([])
})
