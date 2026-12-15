import { expect, test } from '@playwright/test'
import { installApiMock, mockRefundCutoff, seedSession } from '../helpers/mock-backend.ts'

// Mocked and backend-independent (see helpers/mock-backend.ts): no real server is contacted and no data can change.

const classDto = (price: number) => ({
  id: 77, name: 'Lớp Bơi Cơ Bản', courseId: 1, courseName: 'Bơi cơ bản', sportId: 1, sportName: 'Bơi lội',
  level: 'Beginner', learningOutcomes: null, syllabus: null, coachId: 9, coachName: 'HLV Minh', roomName: 'Hồ bơi A',
  maxStudents: 20, seatsLeft: 10, seatBadge: 'AVAILABLE', price,
  startDate: '2027-02-01', endDate: '2027-03-01', daysOfWeek: [1, 3, 5], startTime: '18:00:00', endTime: '19:30:00',
  status: 'OPEN', sessions: [],
})

async function mockClass(page: import('@playwright/test').Page, price: number) {
  await page.route('**/api/public/classes/77', (route) => route.fulfill({ json: classDto(price) }))
}

const STALE_NO_REFUND = /Không hoàn tiền nếu tự hủy/
const FIFTEEN_MINUTES = /15 phút/

test.describe('center policy wording', () => {
  test('footer policy dialog lists the five policy areas and closes with Escape', async ({ page }) => {
    await installApiMock(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Quy định và chính sách trung tâm' }).click()
    const dialog = page.getByTestId('center-policy-dialog')
    await expect(dialog).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveAccessibleName('Quy định và chính sách trung tâm')
    await expect(dialog.getByRole('heading', { level: 3 })).toHaveCount(5)
    await expect(dialog).toContainText('16 tuổi')
    await expect(dialog).toContainText('PAR-Q+')
    await expect(dialog).toContainText('VietQR')
    await expect(dialog).toContainText('180 ngày')
    await expect(dialog).not.toContainText(STALE_NO_REFUND)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('public support page says paid cancellations are refunded manually, without a live cutoff claim', async ({ page }) => {
    const api = await installApiMock(page)
    await page.goto('/support')
    const body = page.locator('main')
    await expect(body).toContainText('hoàn 100% thủ công')
    await expect(body).toContainText('mặc định 24 giờ')
    await expect(body).toContainText('Chuyển khoản trễ, sai số tiền hoặc sai nội dung')
    await expect(body).not.toContainText(STALE_NO_REFUND)
    await expect(body).not.toContainText(FIFTEEN_MINUTES)
    expect(api.requested.filter((entry) => entry.includes('/api/system-settings'))).toHaveLength(0)
  })

  test('a paid class page shows the manual refund policy and no stale wording for a visitor', async ({ page }) => {
    const api = await installApiMock(page)
    await mockClass(page, 800_000)
    await page.goto('/classes/77')
    const policy = page.getByTestId('class-refund-policy')
    await expect(policy).toBeVisible()
    await expect(policy).toContainText('hoàn 100% thủ công')
    await expect(policy).toContainText('mặc định 24 giờ')
    await expect(policy).toContainText('Sau khi buổi học đầu tiên bắt đầu, học viên không thể tự hủy đăng ký đã được xác nhận.')
    await expect(page.locator('body')).not.toContainText(STALE_NO_REFUND)
    await expect(page.locator('body')).not.toContainText(FIFTEEN_MINUTES)
    expect(api.requested.filter((entry) => entry.includes('/api/system-settings'))).toHaveLength(0)
  })

  test('a free class page still explains cancellation and the started-class restriction', async ({ page }) => {
    await installApiMock(page)
    await mockClass(page, 0)
    await page.goto('/classes/77')
    const policy = page.getByTestId('class-refund-policy')
    await expect(policy).toContainText('Lớp miễn phí (0 ₫)')
    await expect(policy).toContainText('Sau khi buổi học đầu tiên bắt đầu, học viên không thể tự hủy đăng ký đã được xác nhận.')
  })

  for (const scenario of [
    { name: 'a non-default cutoff of 48 hours', hours: 48, expected: ['ít nhất 48 giờ', 'mức 48 giờ'], unexpected: ['mặc định 24 giờ'] },
    { name: 'a cutoff of 0 hours', hours: 0, expected: ['trước khi buổi học đầu tiên bắt đầu'], unexpected: ['mặc định 24 giờ', 'Hủy sát giờ hơn'] },
  ]) {
    test(`a manager sees ${scenario.name} as the live cutoff`, async ({ page }) => {
      await installApiMock(page)
      await seedSession(page, { role: 'Manager' })
      await mockRefundCutoff(page, scenario.hours)
      await mockClass(page, 800_000)
      await page.goto('/classes/77')
      const policy = page.getByTestId('class-refund-policy')
      for (const text of scenario.expected) await expect(policy).toContainText(text)
      for (const text of scenario.unexpected) await expect(policy).not.toContainText(text)
    })
  }

  test('a manager whose settings read fails keeps the neutral wording instead of claiming 24 hours is live', async ({ page }) => {
    await installApiMock(page)
    await seedSession(page, { role: 'Manager' })
    await mockRefundCutoff(page, undefined)
    await mockClass(page, 800_000)
    await page.goto('/classes/77')
    const policy = page.getByTestId('class-refund-policy')
    await expect(policy).toContainText('theo thời hạn trung tâm cấu hình, mặc định 24 giờ')
    await expect(policy).not.toContainText('theo cấu hình hiện hành')
  })

  test('a member never requests the manager-only settings', async ({ page }) => {
    const api = await installApiMock(page)
    await seedSession(page, { role: 'Member' })
    await mockClass(page, 800_000)
    await page.route('**/api/classes/77/booking-check', (route) => route.fulfill({ json: { canEnroll: true, reasons: [] } }))
    await page.goto('/classes/77')
    await expect(page.getByTestId('class-refund-policy')).toContainText('mặc định 24 giờ')
    expect(api.requested.filter((entry) => entry.includes('/api/system-settings'))).toHaveLength(0)
  })
})
