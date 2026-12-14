import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Sidebar of the portals (`DashboardLayout`). Since PR #109 the groups with more than one entry are a single-open
 * accordion: only the group of the current page is expanded, so an entry of another group is not in the DOM until its
 * group toggle (`aria-label="Mục <group>"`, `aria-expanded`) is pressed. Groups with one entry have no toggle.
 *
 * These helpers open the group through the real toggle and return the entry button; they never click a hidden control.
 */

function sidebar(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Điều hướng chính' })
}

/**
 * On a phone the sidebar is a drawer behind the "Mở menu điều hướng" button, so the entries are outside the viewport until it
 * is opened. On wider screens that button is not shown and nothing happens.
 */
async function openDrawerIfCollapsed(page: Page): Promise<void> {
  const opener = page.getByRole('button', { name: 'Mở menu điều hướng' })
  if (await opener.isVisible()) {
    await opener.click()
    await expect(page.getByRole('button', { name: 'Đóng menu điều hướng' }).first()).toBeVisible()
  }
}

/** Expand the sidebar group (a no-op when it is already open or has no toggle because it holds a single entry). */
export async function openNavGroup(page: Page, group: string): Promise<Locator> {
  await openDrawerIfCollapsed(page)
  const nav = sidebar(page)
  const section = nav.getByRole('group', { name: group, exact: true })
  await expect(section, `sidebar group "${group}" must exist`).toBeVisible()
  const toggle = section.getByRole('button', { name: `Mục ${group}`, exact: true })
  if ((await toggle.count()) > 0 && (await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  }
  return section
}

/** The sidebar entry `label` of `group`, with the group opened. */
export async function navEntry(page: Page, group: string, label: string): Promise<Locator> {
  const section = await openNavGroup(page, group)
  return section.getByRole('button', { name: label, exact: true })
}

/** Open a sidebar entry that navigates (it is clicked; the caller asserts the resulting page). */
export async function openNavEntry(page: Page, group: string, label: string): Promise<void> {
  await (await navEntry(page, group, label)).click()
}

/**
 * Expand every collapsible group, one after the other (the accordion keeps one open), and report which entry labels
 * were visible at some point. Used to prove an entry is absent from the whole sidebar, not merely collapsed.
 */
export async function visibleNavLabelsAcrossGroups(page: Page): Promise<string[]> {
  const nav = sidebar(page)
  const groupNames = await nav.getByRole('group').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') ?? ''))
  const labels = new Set<string>()
  for (const name of groupNames.filter(Boolean)) {
    const section = await openNavGroup(page, name)
    for (const text of await section.getByRole('button').allInnerTexts()) labels.add(text.trim())
  }
  return [...labels]
}
