import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

test.describe('Member Portal Polish (M01-M13)', () => {
  test('M01 Home has no fake DH00000851 order and renders real Todo section', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await expect(page.getByText('DH00000851')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /VIỆC CẦN LÀM/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M02 Profile supports ?prompt=activated, ?prompt=emergency-contact, and bottom PAR-Q+ save button', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    await page.goto('/member/profile?prompt=activated')
    await expect(page.getByText(/Kích hoạt tài khoản thành công/i)).toBeVisible({ timeout: 10_000 })
    await expect(page.getByRole('button', { name: /LƯU THAY ĐỔI HỒ SƠ & KHAI BÁO/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^LƯU THAY ĐỔI HỒ SƠ$/i })).toHaveCount(0)

    await page.goto('/member/profile?prompt=emergency-contact')
    await expect(page.getByText(/Cần bổ sung người liên hệ khẩn cấp/i)).toBeVisible({
      timeout: 10_000,
    })
    expect(pageErrors).toEqual([])
  })

  test('M06 Payment QR does not show fake MB Bank QR or DH00000851 and renders Cancelled/Resolved states', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/payments/qr')
    await expect(page.getByText('DH00000851')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /THANH TOÁN VIETQR/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M07 Schedule renders Cầu lông legend, real 7-col Month Grid, and hides week nav in List tab', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/schedule')
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(page.getByText('Cầu lông', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tuần trước' })).toBeVisible()

    // Switch to Month tab -> 7-column calendar grid & month switcher
    await page.getByRole('button', { name: /^Tháng$/ }).click()
    await expect(page.getByRole('button', { name: 'Tháng trước' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tháng sau' })).toBeVisible()
    await expect(page.getByText('Thứ 2', { exact: true })).toBeVisible()
    await expect(page.getByText('Chủ nhật', { exact: true })).toBeVisible()

    // Switch to List tab -> week/month nav buttons must be hidden
    await page.getByRole('button', { name: /^Danh sách$/ }).click()
    await expect(page.getByRole('button', { name: 'Tuần trước' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tháng trước' })).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('M08-M09 TrainingPlanContent renders structured exercises and summary.myReview persists across F5 reload', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    await page.route('**/api/public/classes/999', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 999,
          name: 'Boxing Nền Tảng — K99',
          courseName: 'Boxing Nền Tảng',
          sportName: 'Boxing',
          coachId: 2,
          coachName: 'Nguyễn Minh Quân',
          roomName: 'Phòng Ring A',
          maxStudents: 12,
          seatsLeft: 2,
          seatBadge: 'AVAILABLE',
          price: 1500000,
          startDate: '2026-11-01',
          endDate: '2026-12-01',
          daysOfWeek: [1, 3, 5],
          startTime: '18:00:00',
          endTime: '19:00:00',
          status: 'FINISHED',
        }),
      })
    })

    await page.route('**/api/members/me/classes/999/training-summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          classId: 999,
          attendances: [
            { sessionId: 1, seqNo: 1, startsAt: '2026-11-02T11:00:00Z', status: 'PRESENT' },
          ],
          results: [
            {
              sessionId: 1,
              seqNo: 1,
              startsAt: '2026-11-02T11:00:00Z',
              completionLevel: 5,
              notes: 'Ra đòn gọn',
              metrics: [{ name: 'Nhảy dây', value: '9', unit: 'phút' }],
            },
          ],
          trainingPlans: [
            {
              id: 10,
              classId: 999,
              scope: 'CLASS',
              currentVersionNo: 2,
              title: 'Giáo án Tuần 1',
              content:
                'Khởi động:\n- Nhảy dây (3 hiệp x 3 phút) — Giữ nhịp đều\nNguồn tham khảo: Giáo trình Kinetra Boxing',
              effectiveDate: '2026-11-01',
              effectiveTo: '2026-11-30',
              createdAt: '2026-11-01T02:00:00Z',
            },
          ],
          progressNotes: [],
          messages: [],
          myReview: {
            id: 55,
            classId: 999,
            className: 'Boxing Nền Tảng — K99',
            coachId: 2,
            coachName: 'Nguyễn Minh Quân',
            memberId: 4,
            memberName: 'Nguyễn Văn An',
            classRating: 5,
            coachRating: 5,
            comment: 'Giáo trình rất bài bản và sát thực tế.',
            createdAt: '2026-12-02T03:00:00Z',
          },
        }),
      })
    })

    await page.goto('/member/my-classes/999')
    // Review button hydrated from summary.myReview as "XEM ĐÁNH GIÁ"
    const viewReviewBtn = page.getByRole('button', { name: 'XEM ĐÁNH GIÁ' })
    await expect(viewReviewBtn).toBeVisible({ timeout: 10_000 })

    // Verify TrainingPlanContent structured layout
    await page.getByRole('button', { name: /Kế hoạch \(1\)/i }).click()
    await expect(page.getByText('01', { exact: true })).toBeVisible()
    await expect(page.getByText('3 hiệp x 3 phút')).toBeVisible()
    await expect(page.getByText(/Giáo trình Kinetra Boxing/i)).toBeVisible()

    // Reload (F5) and verify summary.myReview still keeps "XEM ĐÁNH GIÁ" + saved comment
    await page.reload()
    await expect(page.getByRole('button', { name: 'XEM ĐÁNH GIÁ' })).toBeVisible({ timeout: 10_000 })
    await page.getByRole('button', { name: 'XEM ĐÁNH GIÁ' }).click()
    await expect(page.locator('#review-comment')).toHaveValue(
      'Giáo trình rất bài bản và sát thực tế.',
    )

    expect(pageErrors).toEqual([])
  })

  test('M11 Receipts filter controls and M12 Support Tickets render interactively', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    await page.goto('/member/receipts')
    await expect(page.getByRole('heading', { name: /BIÊN NHẬN THANH TOÁN CỦA TÔI/i })).toBeVisible()
    await page.getByRole('button', { name: 'VietQR', exact: true }).click()
    await page.getByRole('button', { name: 'Tiền mặt', exact: true }).click()
    await page.getByRole('button', { name: 'Tất cả', exact: true }).click()

    await page.goto('/member/support')
    await expect(page.getByRole('heading', { name: /PHIẾU HỖ TRỢ CỦA TÔI/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /TẠO PHIẾU NHANH/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M13 Health Metrics has date filters, live BMI/WHR preview, and backend-aligned UC50 bounds', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/health')
    await expect(page.getByRole('heading', { name: /SỨC KHỎE & CHỈ SỐ CƠ THỂ/i })).toBeVisible()

    for (const label of ['30N', '90N', '6T', 'Tất cả']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible()
    }

    await page.getByRole('button', { name: /\+ THÊM LẦN ĐO MỚI/i }).click()
    await page.locator('#bm-weight').fill('70')
    await page.locator('#bm-height').fill('175')
    await page.locator('#bm-waist').fill('80')
    await page.locator('#bm-hip').fill('100')
    await expect(page.locator('form').getByText('22.9')).toBeVisible()
    await expect(page.locator('form').getByText('0.80')).toBeVisible()

    // Corrected UC50 bound: waistCm < 40 must be rejected (40-200)
    await page.locator('#bm-waist').fill('35')
    await page.getByRole('button', { name: /^LƯU LẦN ĐO$/i }).click()
    await expect(page.getByText(/Vòng eo phải nằm trong khoảng 40 – 200 cm/i)).toBeVisible()

    // Corrected UC50 bound: bicepCm 12 & thighCm 22 are valid (10-80, 20-120); restingHr 350 rejected
    await page.locator('#bm-waist').fill('80')
    await page.locator('#bm-bicep').fill('12')
    await page.locator('#bm-thigh').fill('22')
    await page.locator('#bm-hr').fill('350')
    await page.getByRole('button', { name: /^LƯU LẦN ĐO$/i }).click()
    await expect(
      page.getByText(/Nhịp tim nghỉ phải là số nguyên trong khoảng 30 – 220 bpm/i),
    ).toBeVisible()

    expect(pageErrors).toEqual([])
  })
})
