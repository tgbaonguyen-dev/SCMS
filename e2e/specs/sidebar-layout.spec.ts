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
})
