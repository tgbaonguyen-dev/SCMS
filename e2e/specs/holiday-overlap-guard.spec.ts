import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { pickDate } from '../helpers/date-picker.ts'

// Nothing is saved: the overlap is reported before any preview or save request.
test('a holiday range that overlaps a declared holiday is refused before the preview', async ({ page, request }) => {
  const errors = trackPageErrors(page)
  const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
  const holidays = await (await request.get(`${E2E_API_BASE_URL}/api/holiday-closures`, {
    headers: { Authorization: `Bearer ${token}` },
  })).json() as { name: string; startDate: string; endDate: string }[]
  const existing = holidays.find(item => item.startDate >= new Date().toISOString().slice(0, 10))
  test.skip(!existing, 'needs a declared holiday in the future')
  if (!existing) return
  const requests: string[] = []
  page.on('request', candidate => { if (candidate.url().includes('preview-conflicts')) requests.push(candidate.url()) })

  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/holidays')
  await page.getByTestId('new-closure').click()
  await pickDate(page.getByTestId('closure-start-date'), existing.startDate)
  const alert = page.getByTestId('holiday-overlap')
  await expect(alert).toContainText('Khoảng ngày trùng với ngày nghỉ đã có')
  await expect(alert).toContainText(existing.name)
  await expect(page.getByTestId('preview-closure')).toBeDisabled()
  await expect(page.getByRole('dialog').locator('button[type="submit"]')).toBeDisabled()
  expect(requests).toEqual([])
  expect(errors).toEqual([])
})
