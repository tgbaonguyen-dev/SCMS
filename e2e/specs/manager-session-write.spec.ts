import { expect, test } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'
import { findOnTablePage } from '../helpers/table-page.ts'

installWriteGuard()

test('manager adds an extra session from a free slot and sees it after reload', async ({ page }) => {
  const errors = trackPageErrors(page)
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/classes/3')
  await page.getByTestId('add-session').click()
  const save = page.getByTestId('save-session')
  await expect(save).toBeDisabled()
  await page.getByTestId('slot-grid').locator('button:enabled').first().click()
  const created = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/sessions' && response.request().method() === 'POST')
  await save.click()
  const response = await created
  expect(response.status(), await response.text()).toBe(200)
  const session: { id: number; sessionType: string } = await response.json()
  expect(session.sessionType).toBe('EXTRA')
  const row = page.getByTestId('class-session-' + session.id)
  await findOnTablePage(page, row)
  await page.reload()
  await findOnTablePage(page, row)
  expect(errors).toEqual([])
})
