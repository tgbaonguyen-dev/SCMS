import { expect, test } from '@playwright/test'
import { chooseOption } from '../helpers/base-ui-select.ts'

for (const skip of [false, true]) {
  test(`registration after OTP can ${skip ? 'skip' : 'include'} PAR-Q+`, async ({ page }) => {
    await page.setViewportSize({ width: skip ? 390 : 1440, height: 850 })
    await page.route('**/api/auth/register/send-otp', route => route.fulfill({ json: { expiresInSeconds: 300 } }))
    await page.route('**/api/auth/register/verify-otp', route => route.fulfill({ json: { verificationToken: 'verified' } }))
    const user = { id: 1001, fullName: 'Nguyễn Minh An', email: 'parq@example.test', roleCode: 'MEMBER' }
    await page.route('**/api/auth/me', route => route.fulfill({ json: user }))
    await page.route('**/api/auth/register/complete', route => route.fulfill({
      status: 201, json: { user, accessToken: 'test-session', expiresAt: new Date(Date.now() + 3600000).toISOString() },
    }))
    await page.route('**/api/auth/register/complete', route => route.fulfill({
      status: 400, json: { code: 'VERIFICATION_TOKEN_INVALID', message: 'Expired' },
    }), { times: 1 })
    await page.goto('/register')
    await page.getByLabel('Họ và tên').fill('Nguyễn Minh An')
    await page.getByLabel('Email (định danh duy nhất)').fill('parq@example.test')
    await page.getByLabel('Ngày sinh').fill('15032001')
    await chooseOption(page.getByRole('combobox'), skip ? 'Nam' : 'Nữ')
    const verify = async () => {
      await page.getByRole('button', { name: /TIẾP TỤC · GỬI MÃ OTP/i }).click()
      await expect(page.getByText('Bước 2 / 4')).toBeVisible()
      await page.locator('input[inputmode="numeric"]').fill('123456')
      await page.getByRole('button', { name: 'XÁC MINH OTP' }).click()
      await expect(page.getByText('Bước 3 / 4')).toBeVisible()
    }
    await verify()
    const section = page.getByRole('region', { name: /PAR-Q/ })
    await expect(section.getByRole('group', { name: /^\d+\./ })).toHaveCount(skip ? 8 : 9)
    expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    const yes = section.getByRole('group', { name: /bệnh tim/ }).getByRole('button', { name: 'Có', exact: true })
    await yes.click()
    await page.getByLabel(/Ghi chú sức khỏe/).fill('Test note')
    await page.getByRole('button', { name: skip ? 'Bỏ qua' : 'Tiếp tục', exact: true }).click()
    await expect(page.getByText('Bước 4 / 4')).toBeVisible()
    await page.getByPlaceholder('Tối thiểu 8 ký tự, gồm chữ và số').fill('Testpass123')
    await page.getByPlaceholder('Nhập lại mật khẩu').fill('Testpass123')
    const submitted = page.waitForRequest('**/api/auth/register/complete')
    await page.getByRole('button', { name: 'HOÀN TẤT ĐĂNG KÝ' }).click()
    const body = (await submitted).postDataJSON()
    if (skip) {
      expect(body.healthDeclaration).toBeUndefined()
      expect(body.healthNote).toBeUndefined()
    } else {
      expect(body.healthDeclaration).toEqual([true, null, null, null, null, null, null, null, null])
      expect(body.healthNote).toBe('Test note')
    }
    await expect(page.getByText('Vui lòng xác minh lại email')).toBeVisible()
    await verify()
    await expect(yes).toHaveAttribute('aria-pressed', String(!skip))
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click()
    await page.getByPlaceholder('Tối thiểu 8 ký tự, gồm chữ và số').fill('Testpass123')
    await page.getByPlaceholder('Nhập lại mật khẩu').fill('Testpass123')
    await page.getByRole('button', { name: 'HOÀN TẤT ĐĂNG KÝ' }).click()
    await expect(page).toHaveURL(/\/member$/)
  })
}
