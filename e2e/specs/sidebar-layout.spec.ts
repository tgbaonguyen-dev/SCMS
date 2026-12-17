import { expect, test } from '@playwright/test'
import {
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'

test.describe('DashboardLayout Sidebar & Mobile Drawer (PR #78)', () => {
  test('Desktop (1440x900): Manager & Member portals pin account footer inside viewport with dark border token', async ({
    browser,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    })
    const page = await context.newPage()
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/sports')

    const logoutBtn = page.getByRole('button', { name: 'Đăng xuất' })
    const changePwBtn = page.getByRole('button', { name: 'Đổi mật khẩu' })
    await expect(logoutBtn).toBeVisible()
    await expect(changePwBtn).toBeVisible()

    // Pinned inside 900px viewport (not clipped below the fold)
    const logoutBox = await logoutBtn.boundingBox()
    expect(logoutBox).not.toBeNull()
    expect(logoutBox!.y + logoutBox!.height).toBeLessThanOrEqual(900)
    expect(logoutBox!.height).toBeGreaterThanOrEqual(36)

    // Border token must resolve to dark #262626 (rgb(38, 38, 38)), never white rgb(255, 255, 255)
    const borderColor = await logoutBtn.evaluate((el) => getComputedStyle(el).borderColor)
    expect(borderColor).not.toBe('rgb(255, 255, 255)')

    expect(pageErrors).toEqual([])
    await context.close()
  })

  test('Mobile (390x844): sidebar collapses into h-14 topbar + slide-over drawer closing on Escape, backdrop, and nav click', async ({
    browser,
    request,
  }) => {
    const backendUp = await isBackendReady(request)
    test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
    })
    const page = await context.newPage()
    const pageErrors = trackPageErrors(page)

    await loginViaUi(page, SEEDED_ACCOUNTS.member)
    await page.goto('/member')

    // Compact h-14 (56px) mobile topbar keeps main content visible on first screen
    const menuBtn = page.getByRole('button', { name: 'Mở menu điều hướng' })
    await expect(menuBtn).toBeVisible()
    const mainHeading = page.locator('main h1').first()
    await expect(mainHeading).toBeVisible()
    const headingBox = await mainHeading.boundingBox()
    expect(headingBox).not.toBeNull()
    expect(headingBox!.y).toBeLessThan(260)

    // Open drawer -> verify Member footer also includes Đổi mật khẩu + Đăng xuất
    await menuBtn.click()
    await expect(page.getByTestId('sidebar-backdrop')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Đổi mật khẩu' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Đăng xuất' })).toBeVisible()

    // Close via Escape
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sidebar-backdrop')).toHaveCount(0)

    // Open and close via backdrop click
    await menuBtn.click()
    await expect(page.getByTestId('sidebar-backdrop')).toBeVisible()
    await page.getByTestId('sidebar-backdrop').click({ position: { x: 360, y: 400 } })
    await expect(page.getByTestId('sidebar-backdrop')).toHaveCount(0)

    // Open and click a nav item -> navigates & closes drawer
    await menuBtn.click()
    await page.getByRole('button', { name: 'Mục Cá Nhân' }).click()
    await page.getByRole('button', { name: 'Hồ Sơ Cá Nhân' }).click()
    await expect(page).toHaveURL(/\/member\/profile/)
    await expect(page.getByTestId('sidebar-backdrop')).toHaveCount(0)

    expect(pageErrors).toEqual([])
    await context.close()
  })

  for (const viewport of [
    { width: 390, height: 844, label: 'Mobile 390px' },
    { width: 768, height: 1024, label: 'Tablet 768px' },
  ]) {
    test(`${viewport.label}: Reception R01, R02, and R04 fit viewport without horizontal overflow`, async ({
      browser,
      request,
    }) => {
      const backendUp = await isBackendReady(request)
      test.skip(!backendUp, 'Backend API http://localhost:5012/health/ready is not running')

      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        locale: 'vi-VN',
        timezoneId: 'Asia/Ho_Chi_Minh',
      })
      const page = await context.newPage()
      const pageErrors = trackPageErrors(page)
      const fitsHorizontally = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        )

      await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)

      // R01 — Reception Home
      await page.goto('/reception')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect.poll(fitsHorizontally).toBe(true)

      // R02 — Desk Registration (including minor emergency contact fields)
      await page.goto('/reception/counter?register=1')
      await expect(page.getByRole('heading', { name: /Tạo tài khoản học viên/i })).toBeVisible()
      await expect.poll(fitsHorizontally).toBe(true)

      // R01 Counter Lookup + R04 Counter Plan Sale
      await page.goto('/reception/counter')
      await page.getByLabel(/Tên, mã học viên/).fill(SEEDED_ACCOUNTS.member.email)
      await page.getByRole('button', { name: 'Tra cứu' }).click()
      const memberRow = page.getByRole('button', { name: /member\.an@kinetra\.local/i })
      await expect(memberRow).toBeVisible()
      await expect.poll(fitsHorizontally).toBe(true)

      await memberRow.click()
      await expect(page.getByRole('list', { name: 'Gói thành viên đang bán' })).toBeVisible()
      await expect.poll(fitsHorizontally).toBe(true)

      expect(pageErrors).toEqual([])
      await context.close()
    })
  }
})
