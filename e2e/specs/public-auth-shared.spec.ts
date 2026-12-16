import { chooseOption } from '../helpers/base-ui-select.ts'
import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

test.describe('Auth A01-A05 & UC04 polish', () => {
  test('A01 back-to-home works, password toggle works, and /change-password requires auth', async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page)

    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()

    // Password show/hide toggle
    const pwdInput = page.locator('input[autocomplete="current-password"]')
    await expect(pwdInput).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Hiện mật khẩu' }).click()
    await expect(pwdInput).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Ẩn mật khẩu' }).click()
    await expect(pwdInput).toHaveAttribute('type', 'password')

    // "Quay lại Trang chủ" navigates to /
    await page.getByRole('button', { name: 'Quay lại Trang chủ' }).click()
    await expect(page).toHaveURL(/\/$/)

    // /change-password without login shows Login form (auth guard)
    await page.goto('/change-password')
    await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()

    expect(pageErrors).toEqual([])
  })

  test('UC04 logout returns to / and returnTo works after login', async ({ browser, request }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    const context = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
    const page = await context.newPage()
    const pageErrors = trackPageErrors(page)

    // Unauthenticated /change-password -> login -> lands on ChangePasswordPage via returnTo
    await page.goto('/change-password')
    await page.locator('input[type="email"]').fill(SEEDED_ACCOUNTS.member.email)
    await page.locator('input[type="password"]').fill(SEEDED_ACCOUNTS.member.password)
    await page.getByRole('button', { name: 'ĐĂNG NHẬP', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'ĐỔI MẬT KHẨU' })).toBeVisible()
    await expect(page).toHaveURL(/\/change-password/)

    // Return to member portal and log out -> should go straight to /
    await page.getByRole('button', { name: 'Quay lại cổng làm việc' }).click()
    await expect(page).toHaveURL(/\/member/)
    await page.getByRole('button', { name: 'Đăng xuất' }).click()
    await expect(page).toHaveURL(/\/$/)

    expect(pageErrors).toEqual([])
    await context.close()
  })
})

test.describe('Public P01-P06 & Responsive Header polish', () => {
  test('P01 removes fake showreel & consultation form; P04 removes repeated placeholder copy', async ({
    page,
  }) => {
    const pageErrors = trackPageErrors(page)

    await page.goto('/')
    await expect(page.getByText('ĐĂNG KÝ NHẬN TƯ VẤN')).toHaveCount(0)
    await expect(page.getByText('KINETRA CENTER · 5 KHU CHUYÊN BIỆT')).toHaveCount(0)
    await expect(page.getByText('0 buổi ·')).toHaveCount(0)

    await page.goto('/plans')
    await expect(page.getByText(/tính năng dự kiến/i)).toHaveCount(0)
    await expect(page.getByText(/chưa khả dụng/i)).toHaveCount(0)

    // P02 filters: courseId, fromDate, toDate present + Cơ bản level sends BASIC (not BEGINNER)
    await page.goto('/classes')
    await expect(page.getByLabel('Lọc theo khóa học')).toBeVisible()
    await expect(page.getByLabel('Khai giảng từ ngày')).toBeVisible()
    await expect(page.getByLabel('Khai giảng đến ngày')).toBeVisible()

    const basicRequestPromise = page.waitForRequest(
      (req) => req.url().includes('/api/public/classes') && req.url().includes('level=BASIC'),
      { timeout: 5_000 },
    )
    await chooseOption(page.getByLabel('Lọc theo cấp độ'), 'Cơ bản')
    const basicReq = await basicRequestPromise
    expect(basicReq.url()).toContain('level=BASIC')
    expect(basicReq.url()).not.toContain('level=BEGINNER')

    // P03 no fake 4,8 / 5,0 (0 đánh giá)
    const detailBtn = page.getByRole('button', { name: /XEM CHI TIẾT|XEM GỢI Ý/i }).first()
    if ((await detailBtn.count()) > 0) {
      await detailBtn.click()
      await expect(page).toHaveURL(/\/classes\//)
      await expect(page.getByText('4,8 / 5,0 (0 đánh giá)')).toHaveCount(0)
    }

    expect(pageErrors).toEqual([])
  })

  test('Public header hamburger menu works on Mobile (390px) and Tablet (768px)', async ({
    browser,
  }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
    ]) {
      const context = await browser.newContext({ viewport })
      const page = await context.newPage()
      const pageErrors = trackPageErrors(page)

      await page.goto('/')
      const menuBtn = page.getByRole('button', { name: 'Mở menu điều hướng' })
      await expect(menuBtn).toBeVisible()
      await menuBtn.click()
      await expect(page.getByRole('navigation', { name: 'Điều hướng di động' })).toBeVisible()

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
      )
      expect(hasOverflow).toBe(false)
      expect(pageErrors).toEqual([])
      await context.close()
    }
  })

  test('Staff visiting public pages & X02 404 returns to staff portal', async ({
    browser,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    const context = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
    const page = await context.newPage()
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)

    // Staff visiting /classes renders PublicLayout without 403 or MemberPortalLayout
    await page.goto('/classes')
    await expect(page.getByTestId('error-status-403')).toHaveCount(0)
    await expect(page.getByText('Cổng Học viên')).toHaveCount(0)

    // Staff visiting /support sees Staff support queue CTA (not Member /member/support 403)
    await page.goto('/support')
    await expect(page.getByRole('button', { name: 'MỞ HÀNG ĐỢI PHIẾU HỖ TRỢ' })).toBeVisible()

    // Staff internal portal has Thông báo button to open /notifications
    await page.goto('/manager/sports')
    await page.getByRole('button', { name: 'Thông báo' }).click()
    await page.getByText('Xem tất cả thông báo', { exact: true }).click()
    await expect(page).toHaveURL(/\/notifications(\/|$)/)

    // Staff visiting /member/enrollments/1/resolve gets 403 (RBAC guard)
    await page.goto('/member/enrollments/1/resolve')
    await expect(page.getByTestId('error-status-403')).toBeVisible()

    // X02 404 returns Manager to /manager
    await page.goto('/route-khong-ton-tai-e2e')
    await expect(page.getByTestId('error-status-404')).toBeVisible()
    await page.getByRole('button', { name: 'QUAY VỀ CỔNG CỦA BẠN' }).click()
    await expect(page).toHaveURL(/\/manager(\/|$)/)

    expect(pageErrors).toEqual([])
    await context.close()

    // Coach visiting /support routes to /coach (not /reception/support 403)
    const coachCtx = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
    const coachPage = await coachCtx.newPage()
    const coachErrors = trackPageErrors(coachPage)
    await loginViaUi(coachPage, SEEDED_ACCOUNTS.coach)
    await coachPage.goto('/support')
    const coachBtn = coachPage.getByRole('button', { name: 'VỀ CỔNG HUẤN LUYỆN VIÊN' })
    await expect(coachBtn).toBeVisible()
    await coachBtn.click()
    await expect(coachPage).toHaveURL(/\/coach(\/|$)/)
    expect(coachErrors).toEqual([])
    await coachCtx.close()
  })

  test('Member notification deep link /member/enrollments/:id/resolve opens without 404', async ({
    browser,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    const context = await browser.newContext({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
    const page = await context.newPage()
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member/enrollments/1/resolve')
    await expect(page.getByTestId('error-status-404')).toHaveCount(0)
    await expect(page.getByText(/Thông báo hủy lớp này không còn chờ xử lý/)).toBeVisible()

    expect(pageErrors).toEqual([])
    await context.close()
  })
})
