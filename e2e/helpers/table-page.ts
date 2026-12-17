import { expect, type Locator, type Page } from '@playwright/test'

/** Find a seeded record even when more recent records have moved it to a later page. */
export async function findOnTablePage(page: Page, target: Locator) {
  const next = page.getByRole('button', { name: 'Trang sau', exact: true })
  const range = page.getByText(/^Hiển thị \d+–\d+ \/ \d+$/)
  await expect(page.locator('table:not([aria-busy="true"])').first()).toBeVisible()
  while (!(await target.isVisible()) && await next.isVisible() && await next.isEnabled()) {
    const before = await range.innerText()
    await next.click()
    await expect(range).toBeVisible()
    await expect(range).not.toHaveText(before)
  }
  await expect(target).toBeVisible()
}
