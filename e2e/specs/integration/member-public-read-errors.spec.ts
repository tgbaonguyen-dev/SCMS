import { expect, test, type Page, type Request, type Route } from '@playwright/test'
import { E2E_API_BASE_URL, loginCached, SEEDED_ACCOUNTS, getApiToken, trackPageErrors } from '../../helpers/auth.ts'

const COACH_LIST_URL = /\/api\/public\/coaches(\?|$)/
const COACH_DETAIL_URL = /\/api\/public\/coaches\/\d+(\?|$)/
const SCHEDULE_URL = /\/api\/members\/me\/schedule(\?|$)/
const SUMMARY_URL = /\/api\/members\/me\/classes\/\d+\/training-summary/
const ORDERS_URL = /\/api\/orders(\?|$)/

const fail = (status: number) => ({ status, contentType: 'application/json', body: JSON.stringify({ message: 'e2e' }) })

/** Every non-GET request the page sends: a retry must only re-read. */
function trackWrites(page: Page): () => Request[] {
  const writes: Request[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET' && req.url().startsWith(E2E_API_BASE_URL)) writes.push(req)
  })
  return () => writes
}

async function firstCoach(request: Parameters<typeof getApiToken>[0]): Promise<{ id: string; fullName: string }> {
  const res = await request.get(`${E2E_API_BASE_URL}/api/public/coaches?page=1&pageSize=1`)
  expect(res.ok()).toBeTruthy()
  const body = (await res.json()) as { items: Array<{ id: number | string; fullName: string }> }
  return { id: String(body.items[0].id), fullName: body.items[0].fullName }
}

test.describe('Public coaches — read errors and labels', () => {
  test('the coach list shows a retryable error instead of an empty list', async ({ page }) => {
    let down = true
    await page.route(COACH_LIST_URL, (route: Route) => (down ? route.fulfill(fail(500)) : route.continue()))
    await page.goto('/coaches')
    await expect(page.getByText('Không thể tải danh sách Huấn luyện viên')).toBeVisible()
    await expect(page.getByText('Chưa có Huấn luyện viên phù hợp')).toHaveCount(0)
    down = false
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByTestId('view-coach-profile').first()).toBeVisible()
  })

  test('the coach profile separates a server error from a missing coach and labels classes with "HLV"', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    const coach = await firstCoach(request)
    let mode: '500' | 'abort' | 'ok' = '500'
    await page.route(COACH_DETAIL_URL, (route: Route) =>
      mode === '500' ? route.fulfill(fail(500)) : mode === 'abort' ? route.abort('failed') : route.continue(),
    )
    await page.goto(`/coaches/${coach.id}`)
    await expect(page.getByText('Không thể tải hồ sơ huấn luyện viên')).toBeVisible()
    await expect(page.getByText('Không tìm thấy hồ sơ huấn luyện viên.')).toHaveCount(0)
    mode = 'abort'
    const aborted = page.waitForEvent('requestfailed', req => COACH_DETAIL_URL.test(req.url()))
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await aborted
    await expect(page.getByText('Không thể tải hồ sơ huấn luyện viên')).toBeVisible()
    mode = 'ok'
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('heading', { level: 1, name: coach.fullName })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: /LỚP ĐANG MỞ CỦA HLV/i })).toBeVisible()
    await expect(page.getByText(/CỦA COACH/i)).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('an unknown coach is a real "not found", not a retryable error', async ({ page }) => {
    await page.goto('/coaches/99999999')
    await expect(page.getByText('Không tìm thấy hồ sơ huấn luyện viên.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  })
})

test.describe('Member schedule, class detail and payment — read errors, labels and navigation', () => {
  test('a failed schedule read is an error with a working Thử lại that sends no mutation', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.member)
    const writes = trackWrites(page)
    let down = true
    await page.route(SCHEDULE_URL, (route: Route) => (down ? route.fulfill(fail(500)) : route.continue()))
    await page.goto('/member/schedule')
    await expect(page.getByText(/Chưa tải được .*lịch học/)).toBeVisible()
    await expect(page.getByText('Chưa có buổi học nào trong lịch')).toHaveCount(0)

    const retry = page.getByRole('button', { name: 'Thử lại', exact: true })
    await retry.click()
    // The failed retry ends with the same error and an enabled button again (not while it is still "Đang thử lại...").
    await expect(retry).toBeEnabled()
    await expect(page.getByText(/Chưa tải được .*lịch học/)).toBeVisible()
    down = false
    await retry.click()
    await expect(page.getByText(/Chưa tải được .*lịch học/)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: /LỊCH HỌC CỦA TÔI/i })).toBeVisible()
    expect(writes()).toEqual([])
  })

  test('"Lớp của tôi" opens the class the session belongs to, and the coach is labelled "HLV"', async ({ page }) => {
    const pageErrors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.member)
    const schedule = page.waitForResponse((res) => SCHEDULE_URL.test(res.url()) && res.ok())
    await page.goto('/member/schedule')
    const sessions = ((await (await schedule).json()) as {
      sessions: Array<{ classId: number; className: string; sessionId: number; seqNo: number; status: string }>
    }).sessions
    await page.getByRole('button', { name: /^Danh sách$/ }).click()
    const row = page.getByTestId('member-session-list').getByTestId(/^member-session-\d+$/).first()
    await expect(row).toBeVisible()
    const id = await row.getAttribute('data-testid')
    const target = sessions.find(s => `member-session-${s.sessionId}` === id)
    if (!target) throw new Error(`No schedule entry for ${id}`)
    await expect(row).toContainText(`${target.className} · Buổi ${target.seqNo}`)
    await expect(row).toContainText('HLV ')
    await expect(page.getByText(/(^|\s)Coach /)).toHaveCount(0)
    await row.click()
    await page.getByRole('button', { name: 'Lớp của tôi' }).click()

    await expect(page).toHaveURL(new RegExp(`/member/my-classes/${target.classId}$`))
    await expect(page.getByRole('heading', { name: /CHI TIẾT LỚP HỌC/i })).toBeVisible()
    await expect(page.getByText(target.className).first()).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('a failed class-detail read is a retryable error that does not repeat anything', async ({ page, request }) => {
    await loginCached(page, SEEDED_ACCOUNTS.member)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.member.email)
    const res = await request.get(`${E2E_API_BASE_URL}/api/members/me/schedule`, { headers: { Authorization: `Bearer ${token}` } })
    const classId = ((await res.json()) as { sessions: Array<{ classId: number }> }).sessions[0].classId
    const writes = trackWrites(page)
    let down = true
    await page.route(SUMMARY_URL, (route: Route) => (down ? route.fulfill(fail(500)) : route.continue()))
    await page.goto(`/member/my-classes/${classId}`)
    await expect(page.getByText('Không thể tải dữ liệu đào tạo của lớp')).toBeVisible()
    down = false
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click()
    await expect(page.getByText('Không thể tải dữ liệu đào tạo của lớp')).toHaveCount(0)
    expect(writes()).toEqual([])
  })

  test('the payment screen shows a retryable read error and the label "Về trang chủ"', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.member)
    const writes = trackWrites(page)
    let down = true
    await page.route(ORDERS_URL, (route: Route) => (down ? route.fulfill(fail(500)) : route.continue()))
    await page.goto('/member/payments/qr')
    await expect(page.getByText('Không tải được đơn hàng')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Về trang chủ' }).first()).toBeVisible()
    await expect(page.getByText('VỀ TRANG CHỦ MEMBER')).toHaveCount(0)
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByText('Không tải được đơn hàng')).toBeVisible()
    down = false
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByText('Không tải được đơn hàng')).toHaveCount(0)
    expect(writes().filter((req) => req.method() !== 'POST' || !/\/qr$/.test(req.url()))).toEqual([])
  })
})
