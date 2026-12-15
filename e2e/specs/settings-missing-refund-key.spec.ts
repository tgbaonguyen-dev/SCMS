import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { execOwnedSql, getSystemSetting } from '../helpers/integration/db.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

// Deletes and restores one system_settings row: runs only on the disposable stack of e2e/runner.mjs.
installWriteGuard()

const KEY = 'policy.member_cancel_refund_hours'

test.describe.configure({ mode: 'serial' })

// A database built from the canonical schema has no row for this key (it exists only in seed-dev.sql). The runner loads
// the dev seed, so the row is removed on the owned database to reproduce that state and put back afterwards.
test.describe('SCMS-88: G17 on a database without the refund deadline setting', () => {
  test.beforeAll(() => {
    expect(getSystemSetting(KEY), 'the dev seed must provide the row before the test removes it').toBe('24')
    execOwnedSql(`DELETE FROM system_settings WHERE key = '${KEY}';\n`)
  })

  test.afterAll(() => {
    execOwnedSql(`INSERT INTO system_settings (key, group_name, value, default_value, value_type, unit, description)
VALUES ('${KEY}', 'POLICY', '24', '24', 'int', 'giờ', 'Số giờ tối thiểu trước buổi đầu tiên để hủy lớp đã thanh toán được hoàn 100%')
ON CONFLICT (key) DO NOTHING;\n`)
  })

  test('the page says the setting is missing instead of showing a field, and the API cannot create it', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/settings')

    const notice = page.getByRole('status').filter({ hasText: 'Chưa có cấu hình' })
    await expect(notice).toBeVisible()
    await expect(notice).toContainText('Hạn hoàn tiền khi hủy lớp (giờ)')
    await expect(notice).toContainText('mặc định 24 giờ')
    await expect(notice).not.toContainText(KEY)
    // No field, no group row and no fake value for the missing setting.
    await expect(page.getByText('Hạn hoàn tiền khi hủy lớp (giờ)', { exact: true })).toHaveCount(0)

    // The supported update API only edits existing rows: it refuses to create this one (backend blocker, needs the leader).
    const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
    const put = await request.put(`${E2E_API_BASE_URL}/api/system-settings`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { items: [{ key: KEY, value: '24', rowVersion: '0' }] },
    })
    expect(put.status()).toBeGreaterThanOrEqual(400)
    expect(((await put.json()) as { message: string }).message).toContain('Không tìm thấy cấu hình')
    expect(getSystemSetting(KEY)).toBe('')
    expect(pageErrors).toEqual([])
  })
})
