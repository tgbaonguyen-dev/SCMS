import { expect, test, type APIRequestContext, type Browser, type Page, type Route } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  E2E_DEMO_PASSWORD,
  getApiToken,
  isBackendReady,
  loginViaUi,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { chooseOption, selectTrigger } from '../helpers/base-ui-select.ts'
import { datePickerTrigger, pickDate } from '../helpers/date-picker.ts'
import { execOwnedSql, getSystemSetting, setSystemSetting } from '../helpers/integration/db.ts'
import { addDays, vnToday } from '../helpers/vn-date.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

// Writes data (classes, enrollments, orders, refunds, one system setting): runs only on the disposable stack of e2e/runner.mjs.
installWriteGuard()

const RUN = Date.now().toString(36)
// MEMBER_CANCELLED covers a member's own cancellation and a staff cancellation on the member's behalf: the text never says who.
const CANCELLED_WAITING_REFUND = 'Đăng ký lớp đã được hủy và đang chờ hoàn tiền.'
const REFUND_HOURS_KEY = 'policy.member_cancel_refund_hours'

const YOGA = { courseId: 3, roomId: 2, coachId: 3 }

const member = (slug: string) => ({
  email: `member.${slug}@kinetra.local`,
  password: E2E_DEMO_PASSWORD,
  homePath: '/member',
})
// Each case uses a seeded member that has no active class of the sport it enrols in (one active class per sport).
const HUNG = { ...member('hung'), name: 'Bùi Quốc Hùng' }
const DUC = { ...member('duc'), name: 'Phan Trung Đức' }
const TUAN = { ...member('tuan'), name: 'Lê Minh Tuấn' }
const KHOA = member('khoa')

interface ClassRecord { id: number; name: string; sessions: { startsAt: string }[] }
interface EnrollmentResult { enrollmentId: number; status: string; orderId?: number | null; orderCode?: string | null }

const section = (page: Page) => page.locator('section[aria-labelledby="refund-history-title"]')
const dowOf = (iso: string) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1

async function api<T>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  data: unknown,
  email: string,
): Promise<T> {
  const token = await getApiToken(request, email)
  const response = await request.fetch(`${E2E_API_BASE_URL}${path}`, {
    method, data, headers: { Authorization: `Bearer ${token}` },
  })
  expect(response.ok(), `${method} ${path} returned ${response.status()}: ${await response.text()}`).toBeTruthy()
  return (await response.json()) as T
}

async function createClass(
  request: APIRequestContext,
  base: typeof YOGA,
  input: { name: string; daysFromToday: number; startTime: string; endTime: string; price: number; maxStudents?: number },
): Promise<ClassRecord> {
  const startDate = addDays(vnToday(), input.daysFromToday)
  const created = await api<ClassRecord>(request, 'POST', '/api/classes', {
    ...base, name: input.name, startDate, daysOfWeek: [dowOf(startDate)], startTime: input.startTime,
    endTime: input.endTime, maxStudents: input.maxStudents ?? 12, price: input.price,
  }, SEEDED_ACCOUNTS.manager.email)
  return api<ClassRecord>(request, 'POST', `/api/classes/${created.id}/open`, undefined, SEEDED_ACCOUNTS.manager.email)
}

/** The member enrols; a paid class opens a pending order that the receptionist pays in cash. */
async function enrol(request: APIRequestContext, email: string, classId: number, pay: number | null) {
  const result = await api<EnrollmentResult>(request, 'POST', '/api/enrollments', { classId }, email)
  if (pay !== null) {
    expect(result.orderId, 'a paid class must open an order').toBeTruthy()
    await api(request, 'POST', `/api/orders/${result.orderId}/cash`, { amountReceived: pay }, SEEDED_ACCOUNTS.receptionist.email)
  }
  return result
}

async function openSessionList(page: Page) {
  await page.goto('/member/schedule')
  await page.getByRole('button', { name: 'Danh sách', exact: true }).click()
}

const classSessions = (page: Page, className: string) =>
  page.getByTestId('member-session-list').getByTestId(/^member-session-/).filter({ hasText: className })

async function findClassSession(page: Page, className: string) {
  const list = page.getByTestId('member-session-list')
  const next = list.getByTestId('pagination-next')
  const target = classSessions(page, className).first()
  await expect(list.getByTestId(/^member-session-/).first()).toBeVisible()
  while (!(await target.isVisible()) && await next.isVisible() && await next.isEnabled()) {
    const current = list.locator('[aria-current="page"]')
    const before = await current.innerText()
    await next.click()
    await expect(current).not.toHaveText(before)
  }
  await expect(target).toBeVisible()
  return target
}

async function startCancellation(page: Page, className: string) {
  await (await findClassSession(page, className)).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy đăng ký lớp' }).click()
}

async function checkPublicDeadline(request: APIRequestContext, id: number, expected: number) {
  const detail = await request.get(`${E2E_API_BASE_URL}/api/public/classes/${id}`)
  expect(detail.status()).toBe(200)
  expect(Date.parse((await detail.json()).refundDeadline)).toBe(expected)
}

/** Clicks Cancel on M07, confirms the dialog and returns the status that POST /api/enrollments/{id}/cancel answered. */
async function cancelOnSchedule(page: Page, className: string, policy: RegExp) {
  await openSessionList(page)
  await startCancellation(page, className)
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(policy)
  await expect(dialog).toContainText('Sau khi lớp khai giảng')
  const answer = page.waitForResponse((res) => /\/api\/enrollments\/\d+\/cancel$/.test(res.url()) && res.request().method() === 'POST')
  await dialog.getByRole('button', { name: 'XÁC NHẬN HỦY ĐĂNG KÝ' }).click()
  const response = await answer
  expect(response.status()).toBe(200)
  return ((await response.json()) as EnrollmentResult).status
}

/** Runs `body` in a fresh browser context signed in as one account, so two members never share a session. */
async function asAccount(
  browser: Browser,
  account: { email: string; password: string; homePath: string },
  body: (page: Page) => Promise<void>,
) {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await loginViaUi(page, account)
    await body(page)
  } finally {
    await context.close()
  }
}

async function openRefundQueue(page: Page) {
  await page.goto('/reception/needs-action')
  await expect(page.getByTestId('billing-keyword')).toBeVisible()
  await page.getByRole('button', { name: 'Chờ hoàn tiền', exact: true }).click()
}

test.describe.configure({ mode: 'serial' })

test.describe('SCMS-88: member cancellation, refund queue and refund history', () => {
  let hungClass: ClassRecord
  let originalRefundHours = ''

  test.beforeAll(() => {
    originalRefundHours = getSystemSetting(REFUND_HOURS_KEY)
  })

  test.afterAll(() => {
    if (originalRefundHours) setSystemSetting(REFUND_HOURS_KEY, originalRefundHours)
  })

  test('M07: paid enrolment cancelled with enough notice becomes AWAITING_REFUND', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    expect(originalRefundHours, 'the seeded policy must exist').toBe('24')

    hungClass = await createClass(request, YOGA, {
      name: `E2E Hoàn tiền đủ hạn ${RUN}`, daysFromToday: 21, startTime: '06:00', endTime: '07:00', price: 500_000,
    })
    await enrol(request, HUNG.email, hungClass.id, 500_000)

    await loginViaUi(page, HUNG)
    const status = await cancelOnSchedule(page, hungClass.name, /hoàn 100% học phí là \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)
    expect(status).toBe('AWAITING_REFUND')

    await expect(page.getByText(`Đã hủy lớp ${hungClass.name}, chờ hoàn tiền`)).toBeVisible()
    const outcome = page.getByRole('list', { name: 'Kết quả hủy đăng ký' })
    await expect(outcome).toContainText(hungClass.name)
    await expect(outcome).toContainText('Chờ hoàn tiền')
    await expect(outcome).not.toContainText('AWAITING_REFUND')
    // The schedule was reloaded: the cancelled class is gone from the session list.
    await expect(classSessions(page, hungClass.name)).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('M07: a started class cannot be cancelled', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginViaUi(page, { ...HUNG })
    await openSessionList(page)
    await (await findClassSession(page, 'Tennis')).click()
    const tennis = page.getByRole('dialog')
    await expect(tennis).toContainText('Tennis')
    await expect(tennis.getByRole('button', { name: 'Hủy đăng ký lớp' })).toHaveCount(0)

    const schedule = await api<{ sessions: { className: string; enrollmentId: number | null }[] }>(
      request, 'GET', '/api/members/me/schedule', undefined, HUNG.email)
    const enrollmentId = schedule.sessions.find((s) => s.className.includes('Tennis'))?.enrollmentId
    expect(enrollmentId).toBeTruthy()
    const token = await getApiToken(request, HUNG.email)
    const refused = await request.post(`${E2E_API_BASE_URL}/api/enrollments/${enrollmentId}/cancel`, {
      data: {}, headers: { Authorization: `Bearer ${token}` },
    })
    expect(refused.status()).toBeGreaterThanOrEqual(400)
    expect(((await refused.json()) as { message: string }).message).toContain('Lớp đã khai giảng')
  })

  test('M07: cancelling close to the first session gives CANCELLED, just outside the cut-off gives AWAITING_REFUND', async ({ browser, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const near = await createClass(request, YOGA, {
      name: `E2E Sát giờ ${RUN}`, daysFromToday: 1, startTime: '06:00', endTime: '07:00', price: 500_000,
    })
    await enrol(request, DUC.email, near.id, 500_000)
    await enrol(request, TUAN.email, near.id, 500_000)
    const startsAt = near.sessions.map((s) => new Date(s.startsAt).getTime()).sort((a, b) => a - b)[0]
    const hoursUntil = (startsAt - Date.now()) / 3_600_000
    // 15 minutes of margin on both sides of the cut-off keep the case valid while the test runs.
    const insideHours = Math.floor(hoursUntil - 0.25)
    const lateHours = Math.ceil(hoursUntil + 0.25)
    expect(insideHours).toBeGreaterThanOrEqual(1)
    expect(lateHours).toBeLessThanOrEqual(168)

    try {
      // Cut-off later than the class start: the member cancels inside the window => no refund.
      setSystemSetting(REFUND_HOURS_KEY, String(lateHours))
      await checkPublicDeadline(request, near.id, startsAt - lateHours * 3_600_000)
      await asAccount(browser, DUC, async (page) => {
        expect(await cancelOnSchedule(page, near.name, /hoàn 100% học phí là \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)).toBe('CANCELLED')
        await expect(page.getByText(`Đã hủy lớp ${near.name}`, { exact: true })).toBeVisible()
        const late = page.getByRole('list', { name: 'Kết quả hủy đăng ký' })
        await expect(late).toContainText('Đã hủy')
        await expect(late).not.toContainText('Chờ hoàn tiền')
        await expect(late).toContainText('không phát sinh hoàn tiền')
      })

      // Cut-off earlier than the class start: the other member cancels in time => refund is awaited.
      setSystemSetting(REFUND_HOURS_KEY, String(insideHours))
      await checkPublicDeadline(request, near.id, startsAt - insideHours * 3_600_000)
      await asAccount(browser, TUAN, async (page) => {
        expect(await cancelOnSchedule(page, near.name, /hoàn 100% học phí là \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/)).toBe('AWAITING_REFUND')
      })
    } finally {
      setSystemSetting(REFUND_HOURS_KEY, originalRefundHours)
    }
  })

  test('M07: a free class and an unpaid enrolment end as CANCELLED', async ({ browser, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const free = await createClass(request, YOGA, {
      name: `E2E Miễn phí ${RUN}`, daysFromToday: 21, startTime: '15:00', endTime: '16:00', price: 0,
    })
    const paid = await createClass(request, YOGA, {
      name: `E2E Chưa trả ${RUN}`, daysFromToday: 22, startTime: '10:00', endTime: '11:00', price: 500_000,
    })
    const freeResult = await enrol(request, KHOA.email, free.id, null)
    expect(freeResult.status).toBe('ENROLLED')
    await asAccount(browser, KHOA, async (page) => {
      // 21 days out is far inside the default policy window, yet nothing was paid: no refund.
      expect(await cancelOnSchedule(page, free.name, /không phát sinh hoàn tiền/)).toBe('CANCELLED')
      await expect(page.getByRole('list', { name: 'Kết quả hủy đăng ký' })).toContainText('Đã hủy')
      await expect(page.getByText('Chờ hoàn tiền', { exact: true })).toHaveCount(0)
    })

    const unpaid = await enrol(request, DUC.email, paid.id, null)
    expect(unpaid.status).toBe('PENDING_PAYMENT')
    // The pending-order button of M07 cannot cancel an order that was loaded from the server (the order DTO carries no
    // enrollment id), so this case checks the contract the screen relies on: an unpaid enrolment ends as CANCELLED.
    const cancelled = await api<EnrollmentResult>(
      request, 'POST', `/api/enrollments/${unpaid.enrollmentId}/cancel`, { reason: 'E2E unpaid cancellation' }, DUC.email)
    expect(cancelled.status).toBe('CANCELLED')
  })

  test('M07: the cancellation succeeds but the schedule reload fails; the result stays, nothing is sent twice, refresh retries only the reload', async ({ browser, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const cls = await createClass(request, YOGA, {
      name: `E2E Tải lại lỗi ${RUN}`, daysFromToday: 23, startTime: '06:00', endTime: '07:00', price: 500_000,
    })
    await enrol(request, KHOA.email, cls.id, 500_000)

    await asAccount(browser, KHOA, async (page) => {
      await openSessionList(page)
      await findClassSession(page, cls.name)

      // From now on every read of the schedule fails; the cancellation itself is untouched.
      let scheduleDown = true
      await page.route(/\/api\/members\/me\/schedule/, (route) => scheduleDown
        ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Lỗi lịch thử nghiệm' }) })
        : route.continue())
      let cancelPosts = 0
      page.on('request', (req) => { if (req.method() === 'POST' && /\/api\/enrollments\/\d+\/cancel$/.test(req.url())) cancelPosts += 1 })

      await startCancellation(page, cls.name)
      const dialog = page.getByRole('dialog')
      const answer = page.waitForResponse((res) => /\/api\/enrollments\/\d+\/cancel$/.test(res.url()) && res.request().method() === 'POST')
      // Two quick clicks on the confirm button must produce one request.
      await dialog.getByRole('button', { name: 'XÁC NHẬN HỦY ĐĂNG KÝ' }).dblclick()
      const response = await answer
      expect(response.status()).toBe(200)
      expect(((await response.json()) as EnrollmentResult).status).toBe('AWAITING_REFUND')

      // The real result is kept, stale sessions cannot be cancelled again, and the failed reload is reported on its own.
      const outcome = page.getByRole('list', { name: 'Kết quả hủy đăng ký' })
      await expect(outcome).toContainText(cls.name)
      await expect(outcome).toContainText('Chờ hoàn tiền')
      await expect(classSessions(page, cls.name)).toHaveCount(0)
      const alert = page.getByRole('alert').filter({ hasText: 'Chưa làm mới được lịch học' })
      await expect(alert).toBeVisible()
      await expect(alert).toContainText('không cần hủy lại')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(cancelPosts).toBe(1)

      // Retrying the refresh reloads the schedule and never submits the cancellation again.
      scheduleDown = false
      const refreshed = page.waitForResponse((res) => /\/api\/members\/me\/schedule/.test(res.url()))
      await alert.getByRole('button', { name: 'Thử lại' }).click()
      expect((await refreshed).status()).toBe(200)
      await expect(page.getByRole('alert').filter({ hasText: 'Chưa làm mới được lịch học' })).toHaveCount(0)
      await expect(outcome).toContainText('Chờ hoàn tiền')
      await expect(classSessions(page, cls.name)).toHaveCount(0)
      expect(cancelPosts).toBe(1)
    })
  })

  test('M07: the cancel answer of a replaced sign-in cannot disturb the schedule load of the next sign-in', async ({ browser, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(150_000)
    const cls = await createClass(request, YOGA, {
      name: `E2E Doi phien ${RUN}`, daysFromToday: 24, startTime: '06:00', endTime: '07:00', price: 500_000,
    })
    await enrol(request, KHOA.email, cls.id, 500_000)

    // Two tabs of one browser share the stored sign-in: what tab 2 does to it reaches tab 1 as a storage event, while tab 1
    // keeps the same page, the same provider and the request it already sent.
    const context = await browser.newContext()
    try {
      const tab1 = await context.newPage()
      const tab2 = await context.newPage()
      await loginViaUi(tab1, KHOA)
      await openSessionList(tab1)
      await findClassSession(tab1, cls.name)
      await tab1.evaluate(() => { (window as unknown as { __sameApp: string }).__sameApp = 'alive' })

      let heldCancel: Route | undefined
      const heldSchedule: Route[] = []
      let holdSchedule = false
      await tab1.route(/\/api\/enrollments\/\d+\/cancel$/, (route) => { heldCancel = route })
      await tab1.route(/\/api\/members\/me\/schedule/, (route) => {
        if (holdSchedule) heldSchedule.push(route)
        else void route.continue()
      })

      // 1. Member A confirms the cancellation; the request leaves the browser and its answer is held back.
      await startCancellation(tab1, cls.name)
      const answered = tab1.waitForResponse((res) => /\/api\/enrollments\/\d+\/cancel$/.test(res.url()) && res.request().method() === 'POST')
      await tab1.getByRole('dialog').getByRole('button', { name: 'XÁC NHẬN HỦY ĐĂNG KÝ' }).click()
      await expect.poll(() => heldCancel !== undefined).toBe(true)

      // 2. In the other tab A's stored sign-in is dropped without a server logout (as when a sign-in expires there) and member B
      //    signs in. Tab 1 follows through the storage event and starts reading B's schedule, which is held too.
      //    A's access token stays valid, so the held cancellation still succeeds on the server.
      holdSchedule = true
      await tab2.goto('/member')
      await tab2.evaluate(() => window.localStorage.removeItem('scms.auth.session'))
      await loginViaUi(tab2, SEEDED_ACCOUNTS.member)
      await expect(tab2).toHaveURL(/\/member(\/|$)/)
      await expect.poll(() => heldSchedule.length, { timeout: 20_000 }).toBeGreaterThan(0)

      // 3. A's answer arrives while B's read is still in flight, then B's read is released.
      await heldCancel!.continue()
      const answer = await answered
      expect(answer.status()).toBe(200)
      expect(((await answer.json()) as EnrollmentResult).status).toBe('AWAITING_REFUND')
      await tab1.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 500))) // let A's continuation run
      for (const route of heldSchedule) await route.continue()
      holdSchedule = false

      // B sees B's own schedule in the app that was already running (no reload), and nothing of A's cancellation.
      expect(await tab1.evaluate(() => (window as unknown as { __sameApp?: string }).__sameApp)).toBe('alive')
      await expect(tab1).toHaveURL(/\/member\/schedule/)
      await expect(tab1.getByRole('group', { name: 'Lịch học tuần này' })).toBeVisible()
      await expect(tab1.getByText('Bơi Ếch Cơ Bản K01').first()).toBeVisible()
      await expect(tab1.getByText(cls.name)).toHaveCount(0)
      await expect(tab1.getByRole('list', { name: 'Kết quả hủy đăng ký' })).toHaveCount(0)
      await expect(tab1.getByText(/Phiên đăng nhập đã thay đổi|Không thể hủy đăng ký|Đã hủy lớp/)).toHaveCount(0)
      await expect(tab1.getByRole('alert').filter({ hasText: 'Chưa làm mới được lịch học' })).toHaveCount(0)
    } finally {
      await context.close()
    }
  })

  test('R08: the awaiting-refund queue shows eligible cancellations, then staff record the refund and the history updates', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const pageErrors = trackPageErrors(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    const queueAnswer = page.waitForResponse((res) => res.url().includes('/api/billing/needs-action') && res.request().method() === 'GET')
    await openRefundQueue(page)

    // The real backend (PR #122) tells the refund causes apart: members who cancelled in time are MEMBER_CANCELLED.
    const queue = (await (await queueAnswer).json()) as { items: Array<{ memberName?: string; reason: string; type?: string }> }
    expect(queue.items.filter((item) => item.reason === 'MEMBER_CANCELLED').length).toBeGreaterThanOrEqual(2)

    // Hùng cancelled in time (queue); Đức and the free/unpaid cases ended CANCELLED (never queued).
    await expect(page.getByText(HUNG.name).first()).toBeVisible()
    await expect(page.getByText(TUAN.name).first()).toBeVisible()
    await expect(page.locator('[data-testid^="review-"]').filter({ hasText: DUC.name })).toHaveCount(0)
    const hungCard = page.locator('[data-testid^="review-"]').filter({ hasText: HUNG.name })
    await hungCard.getByRole('rowheader').getByRole('button').click()
    await expect(page.getByRole('dialog')).toContainText('Chờ hoàn tiền')
    await page.keyboard.press('Escape')
    await expect(hungCard).toContainText('500.000')
    // MEMBER_CANCELLED does not say who cancelled (member or staff on their behalf): the wording is neutral Vietnamese, no raw code.
    await expect(hungCard).toContainText(CANCELLED_WAITING_REFUND)
    await expect(hungCard).not.toContainText('Trung tâm hủy lớp')
    await expect(hungCard).not.toContainText('Học viên tự hủy')
    await expect(hungCard).not.toContainText('MEMBER_CANCELLED')
    await expect(page.getByText(/MEMBER_CANCELLED|CLASS_CANCELLED/)).toHaveCount(0)

    // The history is a different list: nothing of Hùng yet, only the seeded refund.
    const history = section(page)
    await expect(history.getByRole('heading', { name: 'Lịch sử hoàn tiền' })).toBeVisible()
    await expect(history).toContainText('FT26120988412')
    await expect(history).not.toContainText(HUNG.name)

    await hungCard.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    // The refund note is prefilled with the same neutral wording, never the raw enum code.
    const note = dialog.getByLabel(/Lý do hoàn tiền/)
    await expect(note).toHaveValue(CANCELLED_WAITING_REFUND)
    expect(await note.inputValue()).not.toMatch(/MEMBER_CANCELLED|CLASS_CANCELLED/)
    const reference = `RF${RUN.toUpperCase()}`
    const refundBody: { note?: string } = {}
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/refunds')) Object.assign(refundBody, req.postDataJSON())
    })
    await dialog.getByPlaceholder(/FT263370918273/).fill(reference)
    const posted = page.waitForResponse((res) => res.url().endsWith('/api/refunds') && res.request().method() === 'POST')
    const reloaded = page.waitForResponse((res) => /\/api\/refunds\?/.test(res.url()) && res.request().method() === 'GET')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    expect((await posted).status()).toBe(201)
    expect((await reloaded).status()).toBe(200)

    expect(refundBody.note).toBe(CANCELLED_WAITING_REFUND)
    await expect(page.getByText('Đã ghi nhận hoàn tiền')).toBeVisible()
    await expect(page.locator('[data-testid^="review-"]').filter({ hasText: HUNG.name })).toHaveCount(0)
    // The history was refreshed from the server: the new row carries every field of the contract.
    const row = history.getByRole('row').filter({ hasText: reference })
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('Đăng ký lớp')
    await expect(row).toContainText(hungClass.name)
    await expect(row).toContainText(HUNG.name)
    await expect(row).toContainText('HV')
    await expect(row).toContainText('500.000')
    await expect(row).toContainText(vnToday().split('-').reverse().join('/'))
    await expect(row).toContainText('Nguyễn Hoàng Nam')
    await expect(row).not.toContainText('ENROLLMENT')
    expect(pageErrors).toEqual([])
  })

  test('R08: an enrolment the centre cancelled is labelled as a centre cancellation, with its own refund note (backend CLASS_CANCELLED)', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    // Tuấn's enrolment is awaiting a refund because HE cancelled. Clearing cancelled_at (disposable database only) makes the
    // real backend report the other cause, CLASS_CANCELLED; the value is put back afterwards.
    const selectCancelled = `SELECT e.id FROM enrollments e JOIN users u ON u.id = e.member_id WHERE u.email = '${TUAN.email}' AND e.status = 'AWAITING_REFUND'`
    const stamp = execOwnedSql(`\\pset tuples_only on\n\\pset format unaligned\nSELECT to_char(e.cancelled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') FROM enrollments e JOIN users u ON u.id = e.member_id WHERE u.email = '${TUAN.email}' AND e.status = 'AWAITING_REFUND';\n`)
      .trim().split('\n').find((line) => /^\d{4}-/.test(line))
    expect(stamp, 'Tuấn has a member-cancelled enrolment awaiting a refund').toBeTruthy()
    try {
      execOwnedSql(`UPDATE enrollments SET cancelled_at = NULL WHERE id IN (${selectCancelled});\n`)
      await loginViaUi(page, SEEDED_ACCOUNTS.manager)
      const queueAnswer = page.waitForResponse((res) => res.url().includes('/api/billing/needs-action') && res.request().method() === 'GET')
      await openRefundQueue(page)
      const queue = (await (await queueAnswer).json()) as { items: Array<{ memberName?: string; reason: string }> }
      expect(queue.items.some((item) => item.reason === 'CLASS_CANCELLED')).toBe(true)
      const card = page.locator('[data-testid^="review-"]').filter({ hasText: TUAN.name })
      await expect(card).toContainText('Trung tâm hủy lớp')
      await expect(card).not.toContainText(CANCELLED_WAITING_REFUND)
      await expect(page.getByText(/MEMBER_CANCELLED|CLASS_CANCELLED/)).toHaveCount(0)
      await card.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
      await expect(page.getByRole('dialog').getByLabel(/Lý do hoàn tiền/)).toHaveValue(/^Trung tâm hủy lớp/)
      // Nothing is submitted: the dialog is closed again.
      await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click()
    } finally {
      execOwnedSql(`UPDATE enrollments SET cancelled_at = TIMESTAMPTZ '${stamp} UTC' WHERE id IN (${selectCancelled});\n`)
    }
  })

  test('R08: an enrolment cancelled by the manager on the member\'s behalf gets the same neutral wording and refund note (backend MEMBER_CANCELLED)', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const pageErrors = trackPageErrors(page)
    const cls = await createClass(request, YOGA, {
      name: `E2E Hủy hộ ${RUN}`, daysFromToday: 23, startTime: '12:00', endTime: '13:00', price: 500_000,
    })
    const enrolled = await enrol(request, DUC.email, cls.id, 500_000)
    const path = `/api/enrollments/${enrolled.enrollmentId}/cancel`
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const denied = await request.post(`${E2E_API_BASE_URL}${path}`, {
      data: {}, headers: { Authorization: `Bearer ${token}` },
    })
    expect(denied.status()).toBe(403)
    const cancelled = await api<EnrollmentResult>(
      request, 'POST', path, { reason: 'E2E cancellation by manager' }, SEEDED_ACCOUNTS.manager.email)
    expect(cancelled.status).toBe('AWAITING_REFUND')
    const onBehalf = execOwnedSql(`\\pset tuples_only on\n\\pset format unaligned\nSELECT count(*) FROM audit_logs WHERE action = 'ENROLLMENT_CANCELLED_ON_BEHALF' AND entity_id = '${enrolled.enrollmentId}';\n`)
    expect(onBehalf.split('\n').map((line) => line.trim()).filter(Boolean)).toContain('1')

    // The seeded receptionist holds no refund.record, so the manager records the refund (as in the member-cancel case).
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    const queueAnswer = page.waitForResponse((res) => res.url().includes('/api/billing/needs-action') && res.request().method() === 'GET')
    await openRefundQueue(page)
    const queue = (await (await queueAnswer).json()) as { items: Array<{ memberName?: string; reason: string }> }
    // The backend gives the same code as for a member's own cancellation: the page must not guess who acted.
    expect(queue.items.find((item) => item.memberName === DUC.name)?.reason).toBe('MEMBER_CANCELLED')
    const card = page.locator('[data-testid^="review-"]').filter({ hasText: DUC.name })
    await expect(card).toContainText(CANCELLED_WAITING_REFUND)
    await expect(card).not.toContainText('Học viên tự hủy')
    await expect(card).not.toContainText('Trung tâm hủy lớp')
    await expect(page.getByText(/MEMBER_CANCELLED|CLASS_CANCELLED/)).toHaveCount(0)

    await card.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByLabel(/Lý do hoàn tiền/)).toHaveValue(CANCELLED_WAITING_REFUND)
    const refundBody: { note?: string } = {}
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/refunds')) Object.assign(refundBody, req.postDataJSON())
    })
    await dialog.getByPlaceholder(/FT263370918273/).fill(`RG${RUN.toUpperCase()}`)
    const posted = page.waitForResponse((res) => res.url().endsWith('/api/refunds') && res.request().method() === 'POST')
    await dialog.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
    expect((await posted).status()).toBe(201)
    expect(refundBody.note).toBe(CANCELLED_WAITING_REFUND)
    await expect(page.locator('[data-testid^="review-"]').filter({ hasText: DUC.name })).toHaveCount(0)
    expect(pageErrors).toEqual([])
  })

  test('R08 and G15 share the history: source and date filters, empty state, retry', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/reception/needs-action')
    const history = section(page)
    await expect(history.getByRole('heading', { name: 'Lịch sử hoàn tiền' })).toBeVisible()

    const refundRequests: URL[] = []
    page.on('request', (req) => {
      if (req.method() === 'GET' && /\/api\/refunds\?/.test(req.url())) refundRequests.push(new URL(req.url()))
    })
    const lastRequest = () => refundRequests[refundRequests.length - 1]?.searchParams

    // Source filter: ENROLLMENT keeps the rows, ORDER has none.
    await chooseOption(selectTrigger(history, 'Nguồn hoàn tiền'), 'Đăng ký lớp')
    await history.getByRole('button', { name: 'Lọc lịch sử' }).click()
    await expect.poll(() => lastRequest()?.get('sourceType')).toBe('ENROLLMENT')
    await expect(history).toContainText('FT26120988412')
    await chooseOption(selectTrigger(history, 'Nguồn hoàn tiền'), 'Đơn hàng')
    await history.getByRole('button', { name: 'Lọc lịch sử' }).click()
    await expect.poll(() => lastRequest()?.get('sourceType')).toBe('ORDER')
    await expect(history.getByText('Không có khoản hoàn tiền nào khớp bộ lọc.')).toBeVisible()
    await history.getByRole('button', { name: 'Xóa bộ lọc' }).first().click()
    await expect.poll(() => lastRequest()?.get('sourceType')).toBeNull()
    await expect(history).toContainText('FT26120988412')

    // Date filter: the inclusive range of today holds the refund recorded above, not the seeded one of yesterday.
    const today = vnToday()
    await pickDate(datePickerTrigger(history, 'Từ ngày'), today)
    await pickDate(datePickerTrigger(history, 'Đến ngày'), today)
    await history.getByRole('button', { name: 'Lọc lịch sử' }).click()
    await expect.poll(() => [lastRequest()?.get('fromDate'), lastRequest()?.get('toDate')]).toEqual([today, today])
    await expect(history).toContainText(`RF${RUN.toUpperCase()}`)
    await expect(history).not.toContainText('FT26120988412')
    // The range upper bound cannot be before the lower bound.
    await expect(history.getByRole('button', { name: 'Lọc lịch sử' })).toBeEnabled()

    // Manager transaction history renders the same refund history component without duplicating it in Reports -> Revenue.
    await page.goto('/manager/transactions')
    const reportHistory = section(page)
    await expect(reportHistory.getByRole('heading', { name: 'Lịch sử hoàn tiền' })).toBeVisible()
    await expect(reportHistory).toContainText('FT26120988412')
    await expect(reportHistory).toContainText(`RF${RUN.toUpperCase()}`)

    // Error state with retry: every call fails until the stub is released (React may issue the first read twice).
    let failing = true
    await page.route(/\/api\/refunds\?/, async (route) => {
      if (failing) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Lỗi máy chủ thử nghiệm' }) })
      return route.continue()
    })
    await page.goto('/manager/transactions')
    const broken = section(page)
    await expect(broken.getByRole('alert')).toBeVisible()
    failing = false
    await broken.getByRole('button', { name: 'Thử lại' }).click()
    await expect(broken).toContainText('FT26120988412')
  })

  function seedRefundHistory(): string {
    const prefix = 'PGJUNE2020'
    execOwnedSql(`
INSERT INTO refund_records (order_id, payment_id, enrollment_id, amount, transfer_date, reference_code, note, recorded_by)
SELECT
  CASE WHEN n % 3 = 0 THEN (SELECT id FROM orders ORDER BY id LIMIT 1 OFFSET (n % 5)) END,
  CASE WHEN n % 3 = 1 THEN (SELECT id FROM payments ORDER BY id LIMIT 1 OFFSET (n % 5)) END,
  CASE WHEN n % 3 = 2 THEN (SELECT id FROM enrollments ORDER BY id LIMIT 1 OFFSET (n % 5)) END,
  100000 + n * 1000,
  DATE '2020-06-01' + (n % 25),
  '${prefix}' || LPAD(CAST(n AS text), 3, '0'),
  CASE WHEN n % 4 = 0 THEN NULL ELSE 'Ghi chu phan trang ' || CAST(n AS text) END,
  (SELECT id FROM users WHERE email = 'manager@kinetra.local')
FROM generate_series(1, 25) AS n
WHERE NOT EXISTS (
  SELECT 1 FROM refund_records WHERE transfer_date = DATE '2020-06-01' + (n % 25)
    AND reference_code = '${prefix}' || LPAD(CAST(n AS text), 3, '0')
);
`)
    return prefix
  }

  test('refund history paginates on the server and handles nullable fields', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const prefix = seedRefundHistory()
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/reception/needs-action')
    const history = section(page)
    await expect(history.getByRole('heading', { name: 'Lịch sử hoàn tiền' })).toBeVisible()
    await pickDate(datePickerTrigger(history, 'Từ ngày'), '2020-06-01')
    await pickDate(datePickerTrigger(history, 'Đến ngày'), '2020-06-30')
    const first = page.waitForResponse((res) => /\/api\/refunds\?/.test(res.url()) && new URL(res.url()).searchParams.get('fromDate') === '2020-06-01')
    await history.getByRole('button', { name: 'Lọc lịch sử' }).click()
    const firstQuery = new URL((await first).url()).searchParams
    expect(firstQuery.get('page')).toBe('1')
    expect(firstQuery.get('pageSize')).toBe('5')

    await expect(history).toContainText('Hiển thị 1–5 / 25')
    await expect(history.getByRole('row').filter({ hasText: prefix })).toHaveCount(5)
    await expect(history).toContainText(`${prefix}024`)
    await expect(history).not.toContainText(`${prefix}025`)
    await expect(history.getByRole('button', { name: 'Trang trước' })).toBeDisabled()
    // A refund without a note shows a dash instead of "null" or an empty cell.
    const noNote = history.getByRole('row').filter({ hasText: `${prefix}024` })
    await expect(noNote).not.toContainText('null')
    await noNote.getByRole('button').click()
    await expect(page.getByRole('dialog')).toContainText('Ghi chú: —')
    await page.keyboard.press('Escape')
    await expect(history).not.toContainText('undefined')

    const second = page.waitForResponse((res) => /\/api\/refunds\?/.test(res.url()) && new URL(res.url()).searchParams.get('page') === '2')
    await history.getByRole('button', { name: 'Trang sau' }).click()
    expect(new URL((await second).url()).searchParams.get('pageSize')).toBe('5')
    await expect(history).toContainText('Hiển thị 6–10 / 25')
    await expect(history.getByRole('row').filter({ hasText: prefix })).toHaveCount(5)
    for (const start of [11, 16, 21]) {
      await history.getByRole('button', { name: 'Trang sau' }).click()
      await expect(history).toContainText(`Hiển thị ${start}–${start + 4} / 25`)
      await expect(history.getByRole('row').filter({ hasText: prefix })).toHaveCount(5)
    }
    await expect(history).toContainText(`${prefix}025`)
    await expect(history).toContainText(`${prefix}001`)
    await expect(history.getByRole('button', { name: 'Trang sau' })).toBeDisabled()
    // Every source type is labelled in Vietnamese, never as a raw enum.
    for (const code of ['ORDER', 'PAYMENT', 'ENROLLMENT']) await expect(history).not.toContainText(code)
    for (const [suffix, source] of [['003', 'Đơn hàng'], ['001', 'Thanh toán trùng']]) {
      const row = history.getByRole('row').filter({ hasText: prefix + suffix })
      await row.getByRole('button').click()
      await expect(page.getByRole('dialog')).toContainText(source)
      await page.keyboard.press('Escape')
    }
  })

  test('G19 keeps refund history independent of transaction filters and read errors', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    test.setTimeout(120_000)
    const prefix = seedRefundHistory()
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/transactions')
    const history = section(page)
    await expect(history.getByRole('heading', { name: 'Lịch sử hoàn tiền' })).toBeVisible()
    await pickDate(datePickerTrigger(history, 'Từ ngày'), '2020-06-01')
    await pickDate(datePickerTrigger(history, 'Đến ngày'), '2020-06-30')
    await history.getByRole('button', { name: 'Lọc lịch sử' }).click()
    await expect(history).toContainText('Hiển thị 1–5 / 25')
    await history.getByRole('button', { name: 'Trang sau' }).click()
    await expect(history).toContainText('Hiển thị 6–10 / 25')
    // A marker on the DOM node proves the panel is not remounted by the reload.
    await history.evaluate((el) => { el.setAttribute('data-probe', 'kept') })

    const reloaded = page.waitForResponse(res => res.url().includes('/api/transactions?'))
    await page.getByLabel('Tìm giao dịch').fill('HV00001')
    await page.getByRole('button', { name: 'Lọc giao dịch' }).click()
    expect((await reloaded).status()).toBe(200)

    await expect(history).toHaveAttribute('data-probe', 'kept')
    await expect(history).toContainText('Hiển thị 6–10 / 25')
    await expect(history.getByRole('row').filter({ hasText: prefix })).toHaveCount(5)
    await expect(datePickerTrigger(history, 'Từ ngày')).toHaveValue('01/06/2020')
    await expect(datePickerTrigger(history, 'Đến ngày')).toHaveValue('30/06/2020')

    await page.route(/\/api\/transactions\?/, route =>
      route.fulfill({ status: 500, json: { message: 'Lỗi giao dịch thử nghiệm' } }))
    await page.goto('/manager/transactions')
    await expect(section(page).getByRole('heading', { name: 'Lịch sử hoàn tiền' })).toBeVisible()
    await expect(section(page)).toContainText('FT26120988412')
  })

  test('without refund.record the receptionist sees neither the history nor the record button, and the API refuses', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await page.goto('/reception/needs-action')
    await expect(page.getByTestId('billing-keyword')).toBeVisible()
    await expect(section(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Ghi nhận đã hoàn tiền' })).toHaveCount(0)

    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const listed = await request.get(`${E2E_API_BASE_URL}/api/refunds`, { headers: { Authorization: `Bearer ${token}` } })
    expect(listed.status()).toBe(403)
    const recorded = await request.post(`${E2E_API_BASE_URL}/api/refunds`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { sourceType: 'ENROLLMENT', sourceId: 1, amount: 1, transferDate: vnToday(), referenceCode: 'DENIED1' },
    })
    expect(recorded.status()).toBe(403)
    expect(pageErrors).toEqual([])
  })
})
