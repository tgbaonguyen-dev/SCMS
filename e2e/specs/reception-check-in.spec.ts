import { expect, test } from '@playwright/test'
import { isBackendReady, loginCached, SEEDED_ACCOUNTS } from '../helpers/auth.ts'

test('R01 enables check-in only after the member profile confirms eligibility', async ({ page, request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API is not running')
  await loginCached(page, SEEDED_ACCOUNTS.receptionist)
  let eligible = false
  await page.route(/\/api\/members\/\d+$/, async route => {
    const response = await route.fetch()
    const detail = await response.json()
    const classes = eligible ? [{ id: 10, name: 'Lớp sắp khai giảng', enrollmentId: 12 }] : []
    await route.fulfill({ response, json: {
      ...detail, status: 'ACTIVE', membershipStatus: 'NONE', membershipEndDate: null,
      currentMembershipId: null, activeClasses: classes, activeClassCount: classes.length, checkInEligible: eligible,
    } })
  })
  const button = page.getByRole('button', { name: 'Check-in vào phòng' })
  for (const hasEnrollment of [false, true]) {
    eligible = hasEnrollment
    await page.goto('/reception/counter')
    await page.getByLabel(/Tên, mã học viên/).fill(SEEDED_ACCOUNTS.member.email)
    await page.getByRole('button', { name: 'Tra cứu', exact: true }).click()
    await page.getByRole('button', { name: /member\.an@kinetra\.local/i }).click()
    if (eligible) {
      await expect(button).toBeEnabled()
      await expect(page.getByText('Lớp sắp khai giảng', { exact: true })).toBeVisible()
    } else {
      await expect(button).toBeDisabled()
      await expect(button).toHaveAccessibleDescription(/gói còn hiệu lực/)
    }
  }
})
