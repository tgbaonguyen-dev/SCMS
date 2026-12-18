import { expect, test } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS } from '../helpers/auth.ts'
import { findOnTablePage } from '../helpers/table-page.ts'

test.beforeEach(async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.manager)
})

test('manager can review teaching eligibility and select a local room image', async ({ page }) => {
  await page.goto('/manager/staff')
  await findOnTablePage(page, page.getByTestId('edit-staff-3'))
  await page.getByTestId('edit-staff-3').click()
  for (const id of [1, 4, 7]) await expect(page.getByTestId(`coach-sport-${id}`)).toBeChecked()
  await page.goto('/manager/rooms')
  await page.getByTestId('create-room').click()
  await expect(page.getByRole('dialog').locator('input[type="file"]')).toHaveCount(1)
})

test('open the extra session grid for an ongoing class', async ({ page }) => {
  await page.goto('/manager/classes/3')
  await page.getByTestId('add-session').click()
  await expect(page.getByTestId('slot-grid').getByRole('button').first()).toBeVisible()
})

for (const route of ['room-closures', 'holidays']) {
  test(`manager must preview before saving ${route}`, async ({ page }) => {
    await page.goto('/manager/' + route)
    await page.getByTestId('new-closure').click()
    await expect(page.getByTestId('preview-closure')).toBeVisible()
    await expect(page.getByRole('dialog').locator('button[type="submit"]')).toBeDisabled()
  })
}

for (const [id, status] of [[7, 'pending'], [17, 'locked']] as const) {
  test(`manager can read the PAR-Q+ declaration of a ${status} member`, async ({ page }) => {
    await page.goto('/manager/members')
    await findOnTablePage(page, page.getByTestId(`member-${id}`))
    await page.getByTestId(`member-${id}`).getByRole('button', { name: 'Chi tiết' }).click()
    const dialog = page.getByRole('dialog')
    const measurements = page.waitForResponse(response =>
      new URL(response.url()).pathname === `/api/members/${id}/body-measurements`)
    await dialog.getByRole('button', { name: 'Sức khỏe & PAR-Q+' }).click()
    expect((await measurements).status()).toBe(200)
    await expect(dialog.getByTestId('health-declaration')).toBeVisible()
  })
}

test('mismatched payment only offers recording a refund', async ({ page }) => {
  await page.goto('/manager/needs-action')
  const card = page.getByTestId('review-ORDER-DH20260016')
  const record = card.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' })
  await expect(card.getByRole('button')).toHaveCount(2)
  await expect(record).toHaveCount(1)
  await record.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('dialog').locator('input[readonly]')).toHaveValue(/450.000/)
})
