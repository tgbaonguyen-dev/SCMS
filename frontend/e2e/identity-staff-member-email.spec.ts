import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import type { APIRequestContext } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, loginViaUi, SEEDED_ACCOUNTS } from './helpers/auth.js'
import { installWriteGuard } from './helpers/write-guard.ts'


// Writes data: verified fail-closed against the disposable stack of scripts/e2e-scms78.mjs (see helpers/write-guard.ts).
installWriteGuard()

const PICKUP_DIR = join(process.cwd(), '..', 'backend', 'src', 'SCMS.Api', 'obj', 'auth-mail')

function readLatestOtpFromPickup(targetEmail: string): string {
  const files = readdirSync(PICKUP_DIR)
    .filter((f) => f.endsWith('.eml'))
    .map((f) => ({ path: join(PICKUP_DIR, f), mtime: statSync(join(PICKUP_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)

  for (const file of files) {
    const content = readFileSync(file.path, 'utf8')
    if (content.toLowerCase().includes(`to: ${targetEmail.toLowerCase()}`)) {
      const match = content.match(/OTP:\s*(\d{6})/)
      if (match) return match[1]
    }
  }
  throw new Error(`No OTP email found for ${targetEmail} in ${PICKUP_DIR}`)
}

/**
 * Puts a seeded member's email back through the Manager desk API (no member password needed), so a
 * failing assertion in the middle of the change-email flow cannot leave the shared seed data renamed.
 */
async function restoreMemberEmail(request: APIRequestContext, changedEmail: string, originalEmail: string) {
  const headers = { Authorization: `Bearer ${await getApiToken(request, SEEDED_ACCOUNTS.manager.email)}` }
  const found = await request.get(`${E2E_API_BASE_URL}/api/members`, { headers, params: { search: changedEmail } })
  if (!found.ok()) return
  const member = ((await found.json()) as { items: { id: number; email: string }[] }).items
    .find((item) => item.email.toLowerCase() === changedEmail.toLowerCase())
  if (!member) return
  const base = `${E2E_API_BASE_URL}/api/members/${member.id}/change-email`
  await request.post(`${base}/send-otp`, { headers, data: { newEmail: originalEmail } })
  const confirmed = await request.post(`${base}/confirm`, {
    headers, data: { newEmail: originalEmail, otpCode: readLatestOtpFromPickup(originalEmail) },
  })
  expect(confirmed.ok(), `restoring ${originalEmail} failed with HTTP ${confirmed.status()}`).toBeTruthy()
}

test.describe('SCMS-21 & SCMS-20: Staff, Member Management & Change Email', () => {
  test('Manager creates a Coach, views one-time temp password, edits, locks and unlocks staff', async ({ page }) => {
    const unique = Date.now()
    const coachEmail = `e2e.coach.${unique}@kinetra.local`

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/staff')
    await expect(page.getByRole('heading', { name: 'Quản lý nhân sự' })).toBeVisible()

    // Create new coach
    await page.getByRole('button', { name: 'Thêm nhân sự' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel(/Họ tên/).fill('Lê Quốc Bảo')
    await dialog.getByLabel(/Email/).fill(coachEmail)
    await dialog.getByLabel(/Số điện thoại/).fill('0903334455')
    await dialog.getByLabel(/Vai trò/).selectOption('COACH')
    await dialog.getByRole('button', { name: 'Lưu' }).click()

    // One-time temporary password dialog appears
    const tempPassEl = page.getByTestId('staff-temporary-password')
    await expect(tempPassEl).toBeVisible()
    const tempPassword = (await tempPassEl.textContent())?.trim() ?? ''
    expect(tempPassword.length).toBeGreaterThanOrEqual(8)
    await page.getByRole('button', { name: 'Đã lưu mật khẩu' }).click()

    // New coach row is listed
    const coachRow = page.locator('tr', { hasText: coachEmail })
    await expect(coachRow).toBeVisible()

    // Lock and unlock the new coach
    await coachRow.getByRole('button', { name: 'Khóa' }).click()
    const lockDialog = page.getByRole('dialog')
    await lockDialog.getByLabel(/Lý do khóa/).fill('Tạm khóa để kiểm thử E2E')
    await lockDialog.getByRole('button', { name: 'Xác nhận' }).click()
    await expect(coachRow.getByText('Đã khóa')).toBeVisible()

    await coachRow.getByRole('button', { name: 'Mở khóa' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận' }).click()
    await expect(coachRow.getByText('Hoạt động')).toBeVisible()
  })

  test('Manager views & updates member profile and locks/unlocks member with reason', async ({ page }) => {
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/members')
    await expect(page.getByRole('heading', { name: 'Quản lý thành viên' })).toBeVisible()

    const memberRow = page.locator('tr', { hasText: 'member.an@kinetra.local' })
    await expect(memberRow).toBeVisible()

    // Open detail dialog and save profile update
    await memberRow.getByRole('button', { name: 'Chi tiết' }).click()
    const detailDialog = page.getByRole('dialog')
    await expect(detailDialog.getByLabel(/Họ tên/)).toBeVisible()
    await detailDialog.getByLabel(/Mục tiêu tập luyện/).fill('Giữ dáng và tăng sức bền E2E')
    await detailDialog.getByRole('button', { name: 'Lưu hồ sơ' }).click()
    await expect(detailDialog.getByText('Đã cập nhật hồ sơ thành viên.')).toBeVisible()
    await detailDialog.getByRole('button', { name: 'Đóng' }).click()

    // Lock and unlock member (reason required for both per UC11)
    await memberRow.getByRole('button', { name: 'Khóa' }).click()
    const lockDialog = page.getByRole('dialog')
    await lockDialog.getByLabel(/Lý do khóa/).fill('Tạm khóa học viên kiểm thử E2E')
    await lockDialog.getByRole('button', { name: 'Xác nhận' }).click()
    await expect(memberRow.getByText('Đã khóa')).toBeVisible()

    await memberRow.getByRole('button', { name: 'Mở khóa' }).click()
    const unlockDialog = page.getByRole('dialog')
    await unlockDialog.getByLabel(/Lý do mở khóa/).fill('Mở khóa lại sau kiểm thử E2E')
    await unlockDialog.getByRole('button', { name: 'Xác nhận' }).click()
    await expect(memberRow.getByText('Hoạt động')).toBeVisible()
  })

  test('Member changes login email via M03 modal using Pickup OTP and logs in with new email', async ({ page, request }) => {
    const unique = Date.now()
    const originalEmail = `e2e.member.${unique}@kinetra.local`
    const newEmail = `linh.changed.${unique}@kinetra.local`

    const profile = { fullName: 'Lê Thanh Linh', dateOfBirth: '2000-01-01', gender: 'FEMALE' }
    const register = `${E2E_API_BASE_URL}/api/auth/register`
    const password = SEEDED_ACCOUNTS.member.password
    await expect(await request.post(`${register}/send-otp`, {
      data: { ...profile, email: originalEmail },
    })).toBeOK()
    const verified = await request.post(`${register}/verify-otp`, {
      data: { email: originalEmail, otpCode: readLatestOtpFromPickup(originalEmail) },
    })
    await expect(verified).toBeOK()
    const { verificationToken } = await verified.json()
    await expect(await request.post(`${register}/complete`, {
      data: { ...profile, verificationToken, password, confirmPassword: password, aiConsent: false },
    })).toBeOK()

    try {
      await loginViaUi(page, { email: originalEmail, password: SEEDED_ACCOUNTS.member.password, homePath: '/member' })
      await page.goto('/member/profile')
      await page.getByRole('button', { name: /Đổi Email/i }).click()

      const modal = page.getByRole('dialog')
      await modal.locator('#change-email-password').fill(SEEDED_ACCOUNTS.member.password)
      await modal.locator('#change-email-new').fill(newEmail)
      await modal.getByRole('button', { name: /Gửi mã xác thực/i }).click()

      await expect(modal.getByText(newEmail)).toBeVisible()
      const otp = readLatestOtpFromPickup(newEmail)
      await modal.locator('input[inputmode="numeric"]').first().fill(otp)
      await modal.getByRole('button', { name: /Xác nhận đổi Email/i }).click()

      // Session revoked -> redirects to login; log in with the new email
      await expect(page).toHaveURL(/\/login/)
      await loginViaUi(page, { email: newEmail, password: SEEDED_ACCOUNTS.member.password, homePath: '/member' })
      await expect(page).toHaveURL(/\/member/)
    } finally {
      await restoreMemberEmail(request, newEmail, originalEmail)
    }
  })
})
