import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { getSystemSetting, setSystemSetting } from '../helpers/integration/db.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

// Changes the AI kill-switch row and puts it back: runs only on the disposable stack of e2e/runner.mjs.
installWriteGuard()

/**
 * SCMS-88 F09 (UC41): a setting with valueType "bool" (ai.enabled) is edited with the shared accessible Switch, never a
 * number field, and is saved as the exact strings "true" / "false" the backend validates.
 */
const KEY = 'ai.enabled'
const LABEL = 'Bật gợi ý bài tập bằng AI'

test.describe.configure({ mode: 'serial' })

test.describe('SCMS-88 F09: boolean settings use a switch', () => {
  test.beforeAll(() => {
    expect(getSystemSetting(KEY), 'the dev seed switches AI on').toBe('true')
  })
  test.afterAll(() => {
    setSystemSetting(KEY, 'true')
  })

  test('edit mode shows a labelled switch (not a number field), dirty state is dropped on cancel, and the save sends "false"', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/settings')
    const group = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Nhóm: AI', exact: true }) })
    // Read-only: readable words, not "true" / "false".
    await expect(group.getByText('Bật', { exact: true })).toBeVisible()
    await expect(group.getByText('true', { exact: true })).toHaveCount(0)
    await expect(group.getByText('Mặc định: Bật')).toBeVisible()

    await group.getByRole('button', { name: 'Sửa nhóm' }).click()
    const toggle = group.getByRole('switch', { name: LABEL })
    await expect(toggle).toBeVisible()
    await expect(toggle).toBeChecked()
    // The two numeric limits of the group stay number fields; the boolean is not one of them.
    await expect(group.getByRole('spinbutton')).toHaveCount(2)
    await expect(group.getByRole('spinbutton', { name: LABEL })).toHaveCount(0)

    // Keyboard operable (accessibility): focus and Space flips it.
    await toggle.focus()
    await page.keyboard.press('Space')
    await expect(toggle).not.toBeChecked()

    // Cancel drops the dirty value: editing again starts from the stored value.
    await group.getByRole('button', { name: 'Hủy' }).click()
    await group.getByRole('button', { name: 'Sửa nhóm' }).click()
    await expect(group.getByRole('switch', { name: LABEL })).toBeChecked()

    await group.getByRole('switch', { name: LABEL }).click()
    let body: { items: Array<{ key: string; value: string }> } | undefined
    page.on('request', (req) => {
      if (req.url().includes('/api/system-settings') && req.method() === 'PUT') body = req.postDataJSON() as typeof body
    })
    await group.getByRole('button', { name: 'Lưu' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(LABEL)
    await expect(dialog.getByText('Bật', { exact: true })).toBeVisible()
    await expect(dialog.getByText('Tắt', { exact: true })).toBeVisible()
    const saved = page.waitForResponse((res) => res.url().includes('/api/system-settings') && res.request().method() === 'PUT')
    await dialog.getByRole('button', { name: 'Xác nhận lưu' }).click()
    expect((await saved).status()).toBe(200)
    expect(body?.items).toEqual([expect.objectContaining({ key: KEY, value: 'false' })])
    expect(body?.items).toHaveLength(1)
    expect(getSystemSetting(KEY)).toBe('false')
    await expect(group.getByText('Tắt', { exact: true })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('the saved value survives a reload, and an unchanged group saves nothing', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/settings')
    const group = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Nhóm: AI', exact: true }) })
    await expect(group.getByText('Tắt', { exact: true })).toBeVisible()
    await group.getByRole('button', { name: 'Sửa nhóm' }).click()
    await expect(group.getByRole('switch', { name: LABEL })).not.toBeChecked()
    let puts = 0
    page.on('request', (req) => { if (req.url().includes('/api/system-settings') && req.method() === 'PUT') puts += 1 })
    await group.getByRole('button', { name: 'Lưu' }).click()
    // No change: no confirmation dialog, no request, edit mode closes.
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(group.getByRole('button', { name: 'Sửa nhóm' })).toBeVisible()
    expect(puts).toBe(0)
  })

  test('the API refuses anything but "true" / "false" for the switch (no silent coercion on the client)', async ({ request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
    const list = await request.get(`${E2E_API_BASE_URL}/api/system-settings`, { headers: { Authorization: `Bearer ${token}` } })
    const items = (await list.json()) as Array<{ key: string; valueType: string; rowVersion?: string }>
    const row = items.find((item) => item.key === KEY)
    expect(row?.valueType).toBe('bool')
    const bad = await request.put(`${E2E_API_BASE_URL}/api/system-settings`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { items: [{ key: KEY, value: '1', rowVersion: row?.rowVersion }] },
    })
    expect(bad.status()).toBe(400)
    expect(getSystemSetting(KEY)).toBe('false')
  })
})
