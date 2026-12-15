import { expect, test, type Page } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { pickDate } from '../helpers/date-picker.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

installWriteGuard()

async function previewAndSave(page: Page, endpoint: string, method: 'POST' | 'PUT') {
  const submit = page.getByRole('dialog').locator('button[type="submit"]')
  await expect(submit).toBeDisabled()
  await page.getByTestId('preview-closure').click()
  await expect(submit).toBeEnabled()
  const saved = page.waitForResponse(response =>
    new URL(response.url()).pathname === endpoint && response.request().method() === method)
  await submit.click()
  const response = await saved
  expect(response.status(), await response.text()).toBe(method === 'POST' ? 201 : 200)
  const record: { id: number; pendingAffectedSessionCount: number } = await response.json()
  expect(record.pendingAffectedSessionCount).toBe(0)
  expect(record.id).toBeGreaterThan(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  return record.id
}

for (const flow of [
  { route: 'room-closures', endpoint: '/api/room-closures', field: 'closure-note', days: 120 },
  { route: 'holidays', endpoint: '/api/holiday-closures', field: 'holiday-name', days: 125 },
]) {
  test(`manager previews, creates, edits and removes ${flow.route} without a pending queue`, async ({ page }) => {
    const errors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/' + flow.route)
    await page.getByTestId('new-closure').click()
    const day = new Date(Date.now() + flow.days * 86400000).toISOString().slice(0, 10)
    await pickDate(page.getByTestId('closure-start-date'), day)
    await page.getByTestId(flow.field).fill('Bảo trì định kỳ')
    const id = await previewAndSave(page, flow.endpoint, 'POST')
    const path = flow.endpoint + '/' + id
    await page.getByTestId('edit-closure-' + id).click()
    await page.getByTestId(flow.field).fill('Bảo trì định kỳ đợt hai')
    expect(await previewAndSave(page, path, 'PUT')).toBe(id)
    await page.getByTestId('remove-closure-' + id).click()
    const deleted = page.waitForResponse(response =>
      new URL(response.url()).pathname === path && response.request().method() === 'DELETE')
    await page.getByTestId('confirm-destructive').click()
    expect((await deleted).status()).toBe(204)
    expect(errors).toEqual([])
  })
}
