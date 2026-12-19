import { expect, type Locator, type Page } from '@playwright/test'

/**
 * List tables sort by clicking a column header: the first click sorts that column, the next one reverses it. The
 * sort dropdown only remains below the `sm` breakpoint (phones), and on lists shown as cards.
 */
export function sortHeader(scope: Page | Locator, column: string): Locator {
  return scope.locator('thead').getByRole('button', { name: column, exact: true })
}

/** The header cell of a sortable column, which carries `aria-sort` (ascending, descending or none). */
export function sortHeaderCell(scope: Page | Locator, column: string): Locator {
  return sortHeader(scope, column).locator('xpath=ancestor::th[1]')
}

/** Clicks a column header until the column is sorted in the given direction (at most three clicks: the full cycle). */
export async function sortBy(scope: Page | Locator, column: string, direction: 'asc' | 'desc'): Promise<void> {
  const wanted = direction === 'asc' ? 'ascending' : 'descending'
  const cell = sortHeaderCell(scope, column)
  for (let click = 0; click < 3; click += 1) {
    if (await cell.getAttribute('aria-sort') === wanted) return
    await sortHeader(scope, column).click()
  }
  await expect(cell).toHaveAttribute('aria-sort', wanted)
}

/** Any visible sort control: a sortable column header on a table, or the sort dropdown on a card list or a phone. */
export function visibleSortControl(scope: Page | Locator): Locator {
  return scope.locator('thead th[aria-sort] button')
    .or(scope.getByRole('combobox', { name: /^Sắp xếp/ }))
    .filter({ visible: true })
    .first()
}
