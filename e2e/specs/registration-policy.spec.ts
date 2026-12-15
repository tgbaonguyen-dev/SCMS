import { expect, test, type Page } from '@playwright/test'
import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { datePickerTrigger, pickDate } from '../helpers/date-picker.ts'
import { installApiMock } from '../helpers/mock-backend.ts'

// Mocked and backend-independent: the OTP and registration endpoints are answered here, so nothing is created anywhere.

const COMPLETE = /\/api\/auth\/register\/complete$/

async function reachPasswordStep(page: Page) {
  const api = await installApiMock(page)
  await page.route('**/api/auth/register/send-otp', (route) => route.fulfill({
    json: { cooldownSeconds: 60, expiresInSeconds: 300, maxAttempts: 5 },
  }))
  await page.route('**/api/auth/register/verify-otp', (route) => route.fulfill({
    json: { verificationToken: 'mock-verification-token' },
  }))
  await page.route('**/api/auth/register/complete', (route) => route.fulfill({
    json: {
      accessToken: 'a', refreshToken: 'r', expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      mustChangePassword: false,
      user: { id: 900, email: 'new.member@example.com', fullName: 'Nguyễn Văn Mới', roleCode: 'Member', permissions: [] },
    },
  }))
  await page.goto('/register')
  await page.getByLabel('Họ và tên').fill('Nguyễn Văn Mới')
  await page.getByLabel('Email (định danh duy nhất)').fill('new.member@example.com')
  await pickDate(datePickerTrigger(page, 'Ngày sinh'), '2000-05-20')
  await chooseOption(selectTrigger(page, 'Giới tính'), 'Nam')
  await page.getByRole('button', { name: 'TIẾP TỤC · GỬI MÃ OTP' }).click()
  await page.locator('input[autocomplete="one-time-code"]').fill('123456')
  await page.getByRole('button', { name: 'XÁC MINH OTP', exact: true }).click()
  await expect(page.getByTestId('register-terms-checkbox')).toBeVisible()
  await page.getByLabel('Mật khẩu mới').fill('Kinetra@2026')
  await page.getByLabel('Xác nhận mật khẩu').fill('Kinetra@2026')
  return api
}

test.describe('registration terms and AI consent', () => {
  test('terms are required: unchecked sends no completion request', async ({ page }) => {
    const api = await reachPasswordStep(page)
    await page.getByRole('button', { name: 'HOÀN TẤT ĐĂNG KÝ' }).click()
    await expect(page.getByText('Vui lòng đồng ý với Quy định và chính sách bảo mật dữ liệu để tiếp tục.')).toBeVisible()
    expect(api.writesTo(COMPLETE)).toHaveLength(0)
  })

  test('terms ticked and AI consent left off completes once with aiConsent false and no policy fields', async ({ page }) => {
    const api = await reachPasswordStep(page)
    await expect(page.getByTestId('register-ai-consent-checkbox')).not.toBeChecked()
    await page.getByTestId('register-terms-checkbox').check()
    await page.getByRole('button', { name: 'HOÀN TẤT ĐĂNG KÝ' }).click()
    await expect.poll(() => api.writesTo(COMPLETE).length).toBe(1)
    const body = api.writesTo(COMPLETE)[0].body as Record<string, unknown>
    expect(body.aiConsent).toBe(false)
    expect(Object.keys(body).filter((key) => /policy|terms|accept/i.test(key))).toEqual([])
  })

  test('AI consent is optional, labelled so, and its note states what is and is not sent', async ({ page }) => {
    await reachPasswordStep(page)
    await expect(page.getByText(/không bắt buộc/).first()).toBeVisible()
    const note = page.locator('#register-ai-note')
    await expect(note).toContainText('ẩn danh')
    await expect(note).toContainText('chỉ số cơ thể')
    await expect(note).not.toContainText(/không (gửi|chia sẻ) chỉ số/)
  })

  test('the terms link opens the policy dialog without leaving the form', async ({ page }) => {
    await reachPasswordStep(page)
    await page.getByRole('button', { name: 'Quy định và chính sách bảo mật dữ liệu' }).click()
    await expect(page.getByTestId('center-policy-dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('center-policy-dialog')).toHaveCount(0)
    await expect(page.getByTestId('register-terms-checkbox')).toBeVisible()
  })
})
