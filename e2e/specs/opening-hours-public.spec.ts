import { expect, test } from '@playwright/test'
import { E2E_API_BASE_URL, isBackendReady, trackPageErrors } from '../helpers/auth.ts'

/**
 * SCMS-88 F04: the public opening hours (top bar and footer of every public page) come from the anonymous
 * `GET /api/public/opening-hours` read of the configured `center.opening_hours`, never from a hardcoded list.
 * Business-read-only: the endpoint is only read or answered with route.fulfill.
 */
const OPENING_HOURS = '**/api/public/opening-hours'
const day = (n: number, open: string, close: string, closed = false) => ({ day: n, open, close, closed })

test.describe('SCMS-88 F04: public opening hours', () => {
  test('shows the configured hours grouped by weekday, in the bar and the footer, without any hardcoded value', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    await page.route(OPENING_HOURS, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        day(1, '07:15', '20:45'), day(2, '07:15', '20:45'), day(3, '07:15', '20:45'),
        day(4, '07:15', '20:45'), day(5, '07:15', '20:45'),
        day(6, '08:00', '17:30'), day(7, '00:00', '00:00', true),
      ]),
    }))
    await page.goto('/')
    const bar = page.getByTestId('opening-hours-bar')
    await expect(bar).toContainText('T2–T6 [ 07:15 – 20:45 ]')
    await expect(bar).toContainText('T7 [ 08:00 – 17:30 ]')
    await expect(bar).toContainText('CN [ Nghỉ ]')
    const footer = page.getByTestId('opening-hours-footer')
    await expect(footer).toContainText('T2–T6')
    await expect(footer).toContainText('07:15 – 20:45')
    await expect(footer).toContainText('Nghỉ')
    // The old hardcoded fallback (05:30–22:00 / 06:00–21:00) must not leak into the page.
    await expect(bar).not.toContainText('05:30')
    await expect(bar).not.toContainText('22:00')
    await expect(footer).not.toContainText('05:30')
    expect(pageErrors).toEqual([])
  })

  test('says so while loading and never shows hours before the answer arrives', async ({ page }) => {
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => { release = resolve })
    await page.route(OPENING_HOURS, async (route) => {
      await held
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([day(1, '09:00', '18:00')]) })
    })
    await page.goto('/')
    const bar = page.getByTestId('opening-hours-bar')
    await expect(bar).toContainText('Đang tải giờ mở cửa')
    await expect(bar).not.toContainText('[')
    release()
    await expect(bar).toContainText('T2 [ 09:00 – 18:00 ]')
    await expect(bar).not.toContainText('Đang tải')
  })

  test('shows an honest error with a retry and recovers on retry', async ({ page }) => {
    let failing = true
    let calls = 0
    await page.route(OPENING_HOURS, async (route) => {
      calls += 1
      if (failing) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'x' }) })
        return
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([day(1, '06:30', '21:30')]) })
    })
    await page.goto('/')
    const bar = page.getByTestId('opening-hours-bar')
    await expect(bar).toContainText('Chưa tải được giờ mở cửa')
    await expect(bar).not.toContainText('[')
    await expect(page.getByTestId('opening-hours-footer')).toContainText('Chưa tải được giờ mở cửa')
    const retry = bar.getByRole('button', { name: 'Thử lại' })
    await expect(retry).toBeVisible()
    failing = false
    const before = calls
    await retry.click()
    await expect(bar).toContainText('T2 [ 06:30 – 21:30 ]')
    expect(calls).toBeGreaterThan(before)
    await expect(bar.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  })

  test('shows "no information" for an empty configuration instead of inventing hours', async ({ page }) => {
    await page.route(OPENING_HOURS, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }))
    await page.goto('/')
    await expect(page.getByTestId('opening-hours-bar')).toContainText('Chưa có thông tin giờ mở cửa')
    await expect(page.getByTestId('opening-hours-footer')).toContainText('Chưa có thông tin giờ mở cửa')
    await expect(page.getByTestId('opening-hours-bar')).not.toContainText('[')
  })

  test('the anonymous endpoint is public, and the page shows what it returns (real backend)', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    // No Authorization header: the endpoint must answer an anonymous caller.
    const response = await request.get(`${E2E_API_BASE_URL}/api/public/opening-hours`)
    expect(response.status()).toBe(200)
    const body = (await response.json()) as Array<{ day: number; open: string; close: string; closed: boolean }>
    expect(Array.isArray(body)).toBe(true)
    await page.goto('/')
    const bar = page.getByTestId('opening-hours-bar')
    if (body.length === 0) {
      await expect(bar).toContainText('Chưa có thông tin giờ mở cửa')
    } else {
      const first = body.find((item) => !item.closed)
      if (first) await expect(bar).toContainText(`${first.open.slice(0, 5)} – ${first.close.slice(0, 5)}`)
    }
  })
})
