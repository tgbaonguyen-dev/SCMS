import { expect, test } from '@playwright/test'
import { loginCached, SEEDED_ACCOUNTS } from '../../helpers/auth.ts'
import { installWriteGuard } from '../../helpers/write-guard.ts'

installWriteGuard()

test('manager refunds only the money received on a mismatched order', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/needs-action')
  const search = page.locator('input[aria-label="Tìm mục đối soát"]')
  await search.fill('DH20260016')
  await search.press('Enter')
  const card = page.getByTestId('review-ORDER-DH20260016')
  await expect(card.getByRole('button')).toHaveCount(1)
  await card.getByRole('button').click()
  await page.getByTestId('refund-reference').fill('FTReview20260016')
  const posted = page.waitForResponse(res =>
    new URL(res.url()).pathname === '/api/refunds' && res.request().method() === 'POST')
  await page.getByTestId('refund-confirm').click()
  const response = await posted
  expect(response.status(), await response.text()).toBe(201)
  expect(response.request().postDataJSON()).toMatchObject({ sourceType: 'ORDER', amount: 450000 })
  const reloaded = page.waitForResponse('**/api/billing/needs-action*')
  await page.reload()
  await reloaded
  const filtered = page.waitForResponse(res => res.url().includes('/api/billing/needs-action') && res.url().includes('DH20260016'))
  await search.fill('DH20260016')
  await search.press('Enter')
  expect((await filtered).ok()).toBe(true)
  await expect(card).toHaveCount(0)
})
