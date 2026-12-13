import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Interaction helper for the shared `Select` of the application (`src/components/ui/Select.tsx`, built on Base UI).
 *
 * Why this exists: that component is NOT a native `<select>`. The control is a `button[role=combobox]`, the options
 * live in a popup rendered through a portal at the end of `<body>` (`[role=listbox]` > `[role=option]`), and an option's
 * `value` is not exposed in the DOM. Playwright's `selectOption()` therefore fails with "Element is not a <select>
 * element". `selectOption()` stays correct for the few native `<select>` elements the application still has (they are
 * listed in e2e/README.md "Select compatibility"); everything else goes through this file.
 *
 * Rules the helper follows (they are checked by scripts/lib/e2e-helpers.test.mjs):
 *   - it acts only through the real UI: click the trigger, click the option; no script injection, no forced clicks;
 *   - no fixed sleeps: every wait is a web-first assertion on the DOM state the next step needs;
 *   - no positional locators: the option is found by its accessible name inside the popup that THIS trigger opened
 *     (`aria-controls`), so two Selects on one page never interfere, and an ambiguous name fails (strict mode) instead
 *     of silently picking one;
 *   - if the wanted option does not exist, or it is disabled, the helper closes the popup, leaves the selection
 *     untouched and throws; it never chooses another option;
 *   - after the click it verifies the trigger now shows the chosen option.
 */

/** Accessible name of an option: a string matches the whole name (exactly, after whitespace normalisation); a RegExp is tested against it. */
export type OptionName = string | RegExp

export interface ChooseOptionSettings {
  /** Maximum time for each web-first wait inside the helper (default: Playwright's expect timeout). */
  timeout?: number
}

function describeName(name: OptionName): string {
  return typeof name === 'string' ? JSON.stringify(name) : String(name)
}

/**
 * The Select trigger with this accessible name (its label or aria-label), optionally limited to a scope such as a dialog.
 * Like `getByLabel`, a string matches as a case-insensitive substring unless `exact` is set: a label wrapping the control
 * contributes its text to the name. Strict mode still rejects a name that matches more than one Select.
 */
export function selectTrigger(scope: Page | Locator, name: string | RegExp, options: { exact?: boolean } = {}): Locator {
  return scope.getByRole('combobox', { name, exact: options.exact ?? false })
}

/** The popup opened by `trigger`. It is addressed through `aria-controls`, so it is the right one even with several Selects on the page. */
async function openPopup(trigger: Locator, settings: ChooseOptionSettings): Promise<Locator> {
  const page = trigger.page()
  const timeout = settings.timeout
  await expect(trigger, 'the Select must be visible').toBeVisible({ timeout })
  await expect(trigger, 'the Select must be enabled').toBeEnabled({ timeout })
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
    await trigger.click({ timeout })
  }
  await expect(trigger, 'the Select popup must open').toHaveAttribute('aria-expanded', 'true', { timeout })
  const popupId = await trigger.getAttribute('aria-controls')
  // Base UI links the trigger to its popup while it is open; without the link fall back to the only visible listbox
  // (strict mode throws when there is more than one, so this can never target the wrong Select).
  const popup = popupId ? page.locator(`[id="${popupId}"]`) : page.getByRole('listbox')
  await expect(popup, 'the Select popup must be visible').toBeVisible({ timeout })
  return popup
}

async function closePopup(trigger: Locator, settings: ChooseOptionSettings): Promise<void> {
  if ((await trigger.getAttribute('aria-expanded')) === 'true') {
    await trigger.page().keyboard.press('Escape')
  }
  await expect(trigger, 'the Select popup must close').toHaveAttribute('aria-expanded', 'false', { timeout: settings.timeout })
}

/** Accessible names of every option of the Select (opens and closes the popup; the selection is not changed). */
export async function listOptionNames(trigger: Locator, settings: ChooseOptionSettings = {}): Promise<string[]> {
  const popup = await openPopup(trigger, settings)
  try {
    return (await popup.getByRole('option').allInnerTexts()).map((text) => text.replace(/\s+/g, ' ').trim())
  } finally {
    await closePopup(trigger, settings)
  }
}

/**
 * Choose the option whose accessible name is `option` and prove the Select now shows it.
 * Returns the full text of the chosen option.
 */
export async function chooseOption(trigger: Locator, option: OptionName, settings: ChooseOptionSettings = {}): Promise<string> {
  const timeout = settings.timeout
  const popup = await openPopup(trigger, settings)
  const candidate = popup.getByRole('option', { name: option, exact: typeof option === 'string' })

  // The options of many Selects arrive from the API after the page is shown, so the popup may open before the wanted option
  // exists. Wait (web-first, bounded) for it to appear before concluding that it is missing.
  await expect(candidate).not.toHaveCount(0, { timeout }).catch(() => undefined)

  // Never pick "something else": a missing or disabled option is an error that leaves the Select as it was.
  const matches = await candidate.count()
  if (matches === 0) {
    const available = (await popup.getByRole('option').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
    await closePopup(trigger, settings)
    throw new Error(`Select has no option named ${describeName(option)}. Available options: ${JSON.stringify(available)}`)
  }
  if (matches > 1) {
    await closePopup(trigger, settings)
    throw new Error(`Select option ${describeName(option)} is ambiguous (${matches} matches); use a more specific name.`)
  }
  if ((await candidate.getAttribute('aria-disabled')) === 'true') {
    await closePopup(trigger, settings)
    throw new Error(`Select option ${describeName(option)} is disabled and cannot be chosen.`)
  }

  const chosenText = (await candidate.innerText()).replace(/\s+/g, ' ').trim()
  await candidate.click({ timeout })
  await expect(trigger, 'the Select popup must close after choosing').toHaveAttribute('aria-expanded', 'false', { timeout })
  await expect(trigger, `the Select must now show ${JSON.stringify(chosenText)}`).toContainText(chosenText, { timeout })
  return chosenText
}

/** Assert the Select currently shows `text` (a string is matched as a substring, as for `toContainText`). */
export async function expectSelectedText(trigger: Locator, text: string | RegExp, settings: ChooseOptionSettings = {}): Promise<void> {
  await expect(trigger).toContainText(text, { timeout: settings.timeout })
}

/** Assert that an option exists and is disabled (opens and closes the popup; the selection is not changed). */
export async function expectOptionDisabled(trigger: Locator, option: OptionName, settings: ChooseOptionSettings = {}): Promise<void> {
  const popup = await openPopup(trigger, settings)
  try {
    const candidate = popup.getByRole('option', { name: option, exact: typeof option === 'string' })
    await expect(candidate).toHaveAttribute('aria-disabled', 'true', { timeout: settings.timeout })
  } finally {
    await closePopup(trigger, settings)
  }
}
