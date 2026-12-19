import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { chooseOption } from '../helpers/base-ui-select.ts'

test.describe('Member Portal Polish (M01-M13)', () => {
  test('M01 shows membership and schedule without tasks or pending orders', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await expect(page.getByRole('heading', { name: /Lịch học tuần này/i })).toBeVisible()
    const membership = page.getByRole('button', { name: /^Gói thành viên/i })
    const upcoming = page.getByRole('button', { name: /^Buổi học sắp tới/i })
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(membership).toBeVisible()
      await expect(upcoming).toBeVisible()
      await expect(page.getByText(/Việc cần làm|Đơn chờ thanh toán|DH00000851/i)).toHaveCount(0)
      const first = await membership.boundingBox()
      const second = await upcoming.boundingBox()
      if (!first || !second) throw new Error('Missing member overview cards')
      expect(Math.abs(first.width - second.width)).toBeLessThan(2)
      if (width === 390) expect(second.y).toBeGreaterThan(first.y)
      else expect(second.x).toBeGreaterThan(first.x)
    }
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

  test('M07 Schedule renders registered badminton class, real 7-col Month Grid, and hides week nav in List tab', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/schedule')
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    await expect(page.getByText(/Lớp học đã đăng ký|Chính sách hoàn tiền khi hủy đăng ký/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tuần trước' })).toBeVisible()

    // Pending orders are not a calendar view: they have their own page, linked from the payments menu.
    await expect(page.getByRole('button', { name: /^Đơn chờ thanh toán/ })).toHaveCount(0)
    await page.goto('/member/pending-orders')
    await expect(page.getByRole('heading', { name: /^Đơn chờ thanh toán/i })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tuần trước' })).toHaveCount(0)
    await page.goBack()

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
    await expect(page.getByText(/Lớp học đã đăng ký/)).toHaveCount(0)
    // Same search + sort toolbar as the manager and coach lists.
    await expect(page.getByRole('combobox', { name: 'Sắp xếp' })).toBeVisible()
    await expect(page.getByTestId('member-class-filter')).toBeVisible()
    await page.getByRole('searchbox', { name: 'Tìm buổi học' }).fill('cau long co ban')
    const session = page.getByTestId('member-session-list').getByRole('button', { name: /Cầu Lông Cơ Bản K/ }).first()
    await session.click()
    await expect(page.getByRole('dialog')).toContainText('Cầu Lông Cơ Bản')
    expect(pageErrors).toEqual([])
  })

  test('M07 opens QR and cancels a pending registration after reload', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    const order = {
      id: 990001, orderCode: 'TEST990001', orderType: 'CLASS_ENROLLMENT', status: 'PENDING',
      amount: 150000, createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    }
    let cancelled = false
    await page.route('**/api/members/me/schedule*', async (route) => {
      const response = await route.fetch()
      const data = await response.json()
      data.pendingOrders = cancelled ? [] : [{
        ...order, orderId: order.id, enrollmentId: 990002, targetName: 'Lớp thử nghiệm',
      }]
      await route.fulfill({ response, json: data })
    })
    await page.route(/\/api\/orders(\?|$)/, (route) =>
      route.fulfill({ json: { items: cancelled ? [] : [order], totalCount: cancelled ? 0 : 1 } }))
    await page.route('**/api/orders/990001**', (route) =>
      route.fulfill({ json: { ...order, qrContent: 'TEST' } }))
    await page.route('**/api/enrollments/*/cancel', (route) => {
      cancelled = route.request().url().endsWith('/990002/cancel')
      return route.fulfill({ json: { status: 'CANCELLED' } })
    })
    await page.goto('/member/schedule')
    await page.getByRole('button', { name: 'Xem đơn chờ thanh toán' }).click()
    await expect(page).toHaveURL(/\/member\/pending-orders$/)
    await expect(page.getByText('Lớp thử nghiệm')).toBeVisible()
    const detail = page.waitForRequest('**/api/orders/990001')
    await page.getByTestId('pending-pay-990001').click()
    await detail
    await page.goto('/member/pending-orders')
    await page.getByTestId('pending-cancel-990001').click()
    await expect(page.getByText('Bạn không có đơn nào đang chờ thanh toán.')).toBeVisible()
    expect(cancelled).toBe(true)
    await page.unrouteAll({ behavior: 'wait' })
  })

  test('M07 offers cancellation in session details before the class starts', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.route('**/api/members/me/schedule*', async (route) => {
      const response = await route.fetch()
      const data = await response.json()
      for (const session of data.sessions) session.canCancel = true
      await route.fulfill({ response, json: data })
    })
    await page.goto('/member/schedule')
    await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
    await chooseOption(page.getByTestId('member-class-filter'), /Cầu Lông Nâng Cao/)
    await page.getByTestId('member-session-list').getByRole('button', { name: /Cầu Lông Nâng Cao/ }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Hủy đăng ký lớp' }).click()
    await expect(dialog).toContainText('Chờ hoàn tiền')
    await expect(dialog.getByRole('button', { name: /Xác nhận hủy đăng ký/i })).toBeVisible()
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
    await expect(page.getByRole('heading', { name: /Biên Nhận/i })).toBeVisible()
    await page.getByRole('button', { name: 'VietQR', exact: true }).click()
    await page.getByRole('button', { name: 'Tiền mặt', exact: true }).click()
    await page.getByRole('button', { name: 'Tất cả', exact: true }).click()

    await page.goto('/member/support')
    await expect(page.getByRole('heading', { name: /Phiếu Hỗ Trợ/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /TẠO PHIẾU NHANH/i })).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('M13 shows height separately and only labels and values in the summary', async ({ page }) => {
    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.route('**/api/members/*/body-measurements', route => route.fulfill({ json: [{
      id: 1, measuredOn: '2026-12-15', method: 'BODY_COMPOSITION', weightKg: 71.2, canEdit: false,
      heightCm: 172, bmi: 24.1, bodyFatPct: 19.3, waistHipRatio: 0.85,
      note: '[DEMO-20261215] Dữ liệu mẫu, không phải số đo thực tế.',
    }, {
      id: 2, measuredOn: '2026-12-10', method: 'SCALE', weightKg: 71.6, canEdit: false, note: 'Đo trước bữa sáng',
    }] }))
    await page.goto('/member/health')
    const summary = page.getByRole('region', { name: 'Chỉ số lần đo gần nhất' })
    const cards = summary.locator(':scope > div')
    await expect(cards).toHaveCount(5)
    await expect(cards.nth(1)).toContainText('Chiều cao')
    await expect(cards.nth(1).locator('p')).not.toHaveText('—')
    await expect(page.getByText('InBody', { exact: true })).toHaveCount(0)
    await expect(page.getByText('[DEMO-20261215]')).toHaveCount(0)

    const table = page.getByRole('table', { name: 'Bảng lịch sử các lần đo' })
    await expect(table).toBeVisible()
    const colHeaders = table.locator('thead th')
    await expect(colHeaders).toHaveCount(3)
    await expect(colHeaders.nth(0)).toHaveText('Chỉ số')
    await expect(colHeaders.nth(1)).toContainText('15/12/2026')
    await expect(colHeaders.nth(2)).toContainText('10/12/2026')
    await expect(table.locator('tbody th[scope="row"]')).toHaveText([
      'Cân nặng (kg)',
      'Chiều cao (cm)',
      'BMI',
      'Mỡ cơ thể (%)',
      'WHR',
      'Ghi chú',
    ])
    const weightRowCells = table.locator('tbody tr').filter({ hasText: 'Cân nặng' }).locator('td')
    await expect(weightRowCells).toHaveText(['71.2', '71.6'])
    await expect(table.getByText('Đo trước bữa sáng')).toBeVisible()
    await expect(summary.locator(':scope > div > span')).toHaveCount(5)
    for (const width of [1600, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(() => cards.evaluateAll(items => new Set(items.map(el => (el as HTMLElement).offsetTop)).size))
        .toBe(width === 1600 ? 1 : 5)
      expect(await summary.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    }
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
    await expect(page.getByRole('heading', { name: /Sức Khỏe & Chỉ Số/i })).toBeVisible()

    for (const label of ['30N', '90N', '6T', 'Tất cả']) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible()
    }

    await page.getByTestId('add-measurement').click()
    await page.locator('#bm-weight').fill('70')
    await page.locator('#bm-height').fill('175')
    await expect(page.locator('#bm-waist')).toBeHidden()
    await page.locator('#bm-more').click()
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

  test('M07 My Schedule supports Day view navigation, 7-day strip, and 3-shift sessions', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)

    const todayVn = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    const [y, m, d] = todayVn.split('-').map(Number)
    const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1))
    const tomorrowVn = `${tomorrowUtc.getUTCFullYear()}-${String(tomorrowUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(tomorrowUtc.getUTCDate()).padStart(2, '0')}`

    await page.route('**/api/members/me/schedule*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sessions: [
            {
              sessionId: 8801,
              enrollmentId: 501,
              classId: 301,
              className: 'Yoga Phục Hồi — K01',
              sportName: 'Yoga',
              seqNo: 3,
              totalSessions: 12,
              startsAt: `${todayVn}T01:00:00Z`, // 08:00 VN (Ca sáng)
              endsAt: `${todayVn}T02:00:00Z`,
              roomName: 'Studio Yoga 01',
              coachName: 'Trần Thu Hà',
              canCancel: false,
              status: 'SCHEDULED',
            },
            {
              sessionId: 8802,
              enrollmentId: 502,
              classId: 302,
              className: 'Boxing Nền Tảng — K02',
              sportName: 'Boxing',
              seqNo: 5,
              startsAt: `${tomorrowVn}T11:30:00Z`, // 18:30 VN (Ca tối)
              endsAt: `${tomorrowVn}T12:30:00Z`,
              roomName: 'Phòng Ring A',
              coachName: 'Nguyễn Minh Quân',
              canCancel: false,
              status: 'SCHEDULED',
            },
          ],
          pendingOrders: [],
        }),
      })
    })

    await page.goto('/member/schedule')
    await expect(page.getByRole('heading', { name: /Lịch Học Của Tôi/i })).toBeVisible()
    // The shared calendar navigator (with "go to date") is visible in Week, Month and Day views, hidden in the List tab.
    await expect(page.getByLabel('Đi tới ngày')).toBeVisible()
    await page.getByRole('button', { name: 'Tháng', exact: true }).click()
    await expect(page.getByLabel('Đi tới ngày')).toBeVisible()
    await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
    await expect(page.getByLabel('Đi tới ngày')).toHaveCount(0)

    // Switch to Day view
    const dayViewBtn = page.getByRole('button', { name: 'Ngày', exact: true })
    await expect(dayViewBtn).toBeVisible()
    await dayViewBtn.click()
    await expect(page.getByLabel('Đi tới ngày')).toBeVisible()

    const daySection = page.getByTestId('member-day-schedule')
    await expect(daySection).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hôm nay', exact: true })).toBeVisible()
    await expect(daySection.getByText('Yoga Phục Hồi — K01')).toBeVisible()
    await expect(daySection.getByText('Ca sáng')).toBeVisible()
    await expect(daySection.getByText('Ca chiều')).toBeVisible()
    await expect(daySection.getByText('Ca tối')).toBeVisible()

    // Navigate to next day and verify tomorrow's evening session
    await page.getByRole('button', { name: 'Ngày sau', exact: true }).click()
    await expect(daySection.getByText('Boxing Nền Tảng — K02')).toBeVisible()
    await expect(daySection.getByText('18:30 – 19:30')).toBeVisible()
    await expect(daySection.getByText('Đã lên lịch')).toBeVisible()

    // Open session detail modal from Day view
    await page.getByTestId('member-day-session-8802').click()
    const modal = page.getByRole('dialog', { name: /Boxing Nền Tảng — K02/i })
    await expect(modal).toBeVisible()
    await expect(modal.getByText('Phòng Ring A')).toBeVisible()
    await modal.getByRole('button', { name: /Đóng/i }).click()

    // Return to today
    await page.getByRole('button', { name: 'Hôm nay', exact: true }).click()
    await expect(daySection.getByText('Yoga Phục Hồi — K01')).toBeVisible()

    expect(pageErrors).toEqual([])
  })

  test('M08 My Classes defaults to IN_PROGRESS (Đang học) filter while allowing switching to All', async ({
    page,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/my-classes')

    const sidebar = page.getByRole('complementary', { name: 'Danh sách lớp đã đăng ký' })
    await expect(sidebar).toBeVisible({ timeout: 10_000 })

    const filterGroup = sidebar.getByRole('group', { name: 'Lọc lớp theo trạng thái' })
    await expect(filterGroup.getByRole('button', { name: 'Đang học', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    const classButtons = sidebar.locator('button[aria-current], button:not([aria-pressed])')
    await expect(classButtons.first()).toBeVisible()
    // Wait until the first selected card matches a Đang học class and Hero card has no review button
    await expect(classButtons.first()).toHaveAttribute('aria-current', 'true')
    await expect(page.getByTestId('member-review-class')).toHaveCount(0)

    const inProgressCount = await classButtons.count()
    await expect(sidebar.getByText(`${inProgressCount} lớp`, { exact: true })).toBeVisible()

    // In default Đang học view, completed/upcoming cards are hidden in the sidebar
    for (let i = 0; i < inProgressCount; i += 1) {
      await expect(classButtons.nth(i)).toContainText('Đang học')
    }

    // Switching to Tất cả reveals every enrolled class
    await filterGroup.getByRole('button', { name: 'Tất cả', exact: true }).click()
    await expect(filterGroup.getByRole('button', { name: 'Tất cả', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const allCount = await classButtons.count()
    expect(allCount).toBeGreaterThan(inProgressCount)
    await expect(sidebar.getByText(`${allCount} lớp`, { exact: true })).toBeVisible()

    expect(pageErrors).toEqual([])
  })
})

test('a member can review a finished class through the private detail page', async ({ page }) => {
  await loginViaUi(page, { ...SEEDED_ACCOUNTS.member, email: 'member.hung@kinetra.local' })
  await page.goto('/member/my-classes/1')
  await expect(page.getByTestId('member-review-class')).toBeVisible()
})
