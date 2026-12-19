import { expect, test } from '@playwright/test'
import { loginViaUi, SEEDED_ACCOUNTS } from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'
import { chooseOption } from '../helpers/base-ui-select.ts'

interface Setting {
  key: string
  value: string
  rowVersion: string
}

test('manager screens load their live settings and audit routes', async ({ page }) => {
  await loginViaUi(page, SEEDED_ACCOUNTS.manager)
  const settings = page.waitForResponse((r) => r.url().endsWith('/api/system-settings'))
  await page.goto('/manager/settings')
  expect((await settings).status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Nhóm: AI', exact: true })).toHaveCount(0)
  const audit = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/audit-logs')
  await page.goto('/manager/audit-logs')
  expect((await audit).status()).toBe(200)
  await expect(page.getByLabel('Nhóm thao tác')).toBeVisible()
})

if (process.env.SCMS_AUDIT_WRITE_E2E === '1') {
  // The flag only opts in; the guard proves that the database is the disposable one of the runner (fails closed otherwise).
  installWriteGuard()
  test('a manager saves a setting and sees the same change in the live audit log', async ({ page, request }) => {
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    const read = page.waitForResponse((r) => r.url().endsWith('/api/system-settings') && r.request().method() === 'GET')
    await page.goto('/manager/settings')
    const response = await read
    expect(response.status()).toBe(200)
    const key = 'class.session_reminder_hours'
    const original = ((await response.json()) as Setting[]).find((s) => s.key === key)!
    const next = original.value === '23' ? '24' : '23'
    const section = page.locator('section').filter({ hasText: 'Nhắc buổi học sắp tới trước (giờ)' }).last()
    await section.getByRole('button', { name: 'Sửa nhóm' }).click()
    await section.getByRole('spinbutton', { name: 'Nhắc buổi học sắp tới trước (giờ)', exact: true }).fill(next)
    await section.getByRole('button', { name: 'Lưu', exact: true }).click()
    const saving = page.waitForResponse((r) => r.url() === response.url() && r.request().method() === 'PUT')
    await page.getByRole('button', { name: 'Xác nhận lưu' }).click()
    const saved = await saving
    expect(saved.status()).toBe(200)
    const current = ((await saved.json()) as Setting[]).find((s) => s.key === key)!
    try {
      expect(current.value).toBe(next)
      await page.reload()
      await page.goto('/manager/audit-logs')
      await page.getByLabel('Mã đối tượng').fill(key)
      await chooseOption(page.getByLabel('Nhóm thao tác'), 'Phân quyền và cấu hình')
      const row = page.locator('tbody tr').filter({ hasText: key }).first()
      await row.getByRole('button', { name: 'Xem chi tiết' }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog.getByText(original.value, { exact: true })).toBeVisible()
      await expect(dialog.getByText(next, { exact: true })).toBeVisible()
    } finally {
      const authorization = await saved.request().headerValue('authorization')
      const restored = await request.put(response.url(), {
        headers: { Authorization: authorization! },
        data: { items: [{ key, value: original.value, rowVersion: current.rowVersion }] },
      })
      expect(restored.status()).toBe(200)
    }
  })
}
