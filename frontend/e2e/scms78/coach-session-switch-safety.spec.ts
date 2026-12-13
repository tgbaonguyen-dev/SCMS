import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import { execOwnedSql } from './support/db.ts'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { FX, sessionId } from './support/fixtures.ts'

/**
 * NEW-8 — switching sessions in the attendance / result workspace must never let one session's rows be written to
 * another session. Real backend and real database (owned by the runner); the only interception is a DELAY or a forced
 * failure of a response, so the race window of the original defect (rows of session A still on screen while session B
 * is loading) is held open deterministically.
 *
 * Every test records the OUTGOING write requests (method, session id, body) and then reads the persisted state back
 * through the API, so a failure is "a request carrying session A's data reached session B", never "a locator is missing".
 *
 * Sessions 1-3 of class 1 are shared with coach-session-workspace.spec.ts, which expects them untouched: this file
 * resets them (attendance and results) before and after every test.
 */
const AN = FX.an
const LINH = FX.linh
const CLASS_LABEL = FX.classLabel

type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT'
interface RecordedWrite {
  sessionId: number
  kind: 'attendances' | 'results'
  body: { items: Array<{ memberId: number; status?: AttendanceStatus; completionLevel?: number }> }
}

test.describe.configure({ mode: 'serial' })

function resetSessions() {
  execOwnedSql('DELETE FROM session_results WHERE session_id IN (:fx_s1, :fx_s2, :fx_s3);\nDELETE FROM attendances WHERE session_id IN (:fx_s1, :fx_s2, :fx_s3);\n')
}
test.beforeEach(() => resetSessions())
test.afterEach(() => resetSessions())

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function recordWrites(page: Page): RecordedWrite[] {
  const writes: RecordedWrite[] = []
  page.on('request', (req) => {
    const match = req.method() === 'PUT' ? /\/api\/sessions\/(\d+)\/(attendances|results)$/.exec(new URL(req.url()).pathname) : null
    if (match) writes.push({ sessionId: Number(match[1]), kind: match[2] as RecordedWrite['kind'], body: req.postDataJSON() })
  })
  return writes
}

async function apiAttendance(request: APIRequestContext, token: string, sessionId: number) {
  const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/attendances`, { headers: { Authorization: `Bearer ${token}` } })
  expect(res.ok()).toBeTruthy()
  const body = (await res.json()) as { items: Array<{ memberId: number; status: AttendanceStatus | null }> }
  return Object.fromEntries(body.items.map((i) => [i.memberId, i.status])) as Record<number, AttendanceStatus | null>
}

async function apiResults(request: APIRequestContext, token: string, sessionId: number) {
  const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/results`, { headers: { Authorization: `Bearer ${token}` } })
  expect(res.ok()).toBeTruthy()
  const body = (await res.json()) as { items: Array<{ memberId: number; completionLevel: number | null }> }
  // Only graded rows count: the backend also lists members whose level is still null.
  return Object.fromEntries(body.items.filter((i) => i.completionLevel !== null).map((i) => [i.memberId, i.completionLevel])) as Record<number, number>
}

async function seedAttendance(request: APIRequestContext, token: string, sessionId: number, items: Array<{ memberId: number; status: AttendanceStatus }>) {
  const res = await request.put(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/attendances`, { headers: { Authorization: `Bearer ${token}` }, data: { items } })
  expect(res.ok(), `seeding attendance of session ${sessionId}: HTTP ${res.status()}`).toBeTruthy()
}

async function seedResults(request: APIRequestContext, token: string, sessionId: number, items: Array<{ memberId: number; completionLevel: number }>) {
  const res = await request.put(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/results`, { headers: { Authorization: `Bearer ${token}` }, data: { items } })
  expect(res.ok(), `seeding results of session ${sessionId}: HTTP ${res.status()}`).toBeTruthy()
}

const attendanceRow = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })
const status = (page: Page, member: { name: string }, label: 'Có mặt' | 'Đi trễ' | 'Vắng') =>
  attendanceRow(page, member.name).getByRole('button', { name: label })
const saveAttendanceButton = (page: Page) => page.getByRole('button', { name: 'LƯU ĐIỂM DANH' })
const saveResultsButton = (page: Page) => page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' })

/**
 * Attempts to save no matter what the UI allows: when the button is disabled, the attribute is stripped from the DOM first, so
 * the click reaches the handler. Reports whether the UI had it disabled. The tests assert on the OUTGOING REQUESTS first
 * (that nothing was written is the invariant) and on the UI state afterwards, so a regression fails because a request with
 * another session's data was sent, never because a locator went missing.
 */
async function clickEvenIfDisabled(button: Locator): Promise<{ wasDisabled: boolean }> {
  const wasDisabled = await button.isDisabled()
  if (wasDisabled) {
    await button.evaluate((el) => {
      ;(el as HTMLButtonElement).disabled = false
      el.removeAttribute('disabled')
    })
  }
  await button.click()
  return { wasDisabled }
}

async function openWorkspace(page: Page, sessionId: number, account: { email: string; password: string; homePath: string } = SEEDED_ACCOUNTS.coach, path = '/coach/sessions') {
  await loginCached(page, account)
  await page.goto(path)
  await page.getByLabel('Lớp học').selectOption({ label: CLASS_LABEL })
  await page.getByLabel('Buổi học').selectOption(String(sessionId))
  await expect(page.getByTestId('attendance-progress')).toBeVisible()
}

/** Delays only the GET of one session endpoint; `released` resolves when the delayed response has been delivered. */
async function delayGet(page: Page, sessionId: number, kind: 'attendances' | 'results', ms: number): Promise<{ released: Promise<void> }> {
  let release!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(`**/api/sessions/${sessionId}/${kind}`, async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    await sleep(ms)
    await route.continue()
    release()
  })
  return { released }
}

test.describe('NEW-8 session switching — Coach (C03)', () => {
  test('attendance Save attempted while the next session is loading sends nothing; the intended save afterwards is correct', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const pageErrors = trackPageErrors(page)
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))

    // Unsaved choices of session 1 (exactly the reviewer's reproduction).
    await status(page, AN, 'Có mặt').click()
    await status(page, LINH, 'Vắng').click()
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 2/2')

    const delayed = await delayGet(page, 2, 'attendances', 4000)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))

    // Save is attempted while session 2 is still loading: NOTHING may be sent (primary invariant).
    const attempt = await clickEvenIfDisabled(saveAttendanceButton(page))
    await page.waitForTimeout(800)
    expect(writes, `a write was sent while session 2 was loading: ${JSON.stringify(writes)}`).toEqual([])
    // Session 1's rows are gone immediately and the UI does not offer the save.
    expect(attempt.wasDisabled).toBe(true)
    await expect(page.getByTestId('session-loading')).toBeVisible()
    await expect(page.getByTestId('attendance-progress')).toHaveCount(0)
    await expect(attendanceRow(page, AN.name)).toHaveCount(0)

    await delayed.released
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 0/2')
    // Session 2 shows ITS data (nothing marked), not the choices made for session 1.
    await expect(status(page, AN, 'Có mặt')).toHaveAttribute('aria-pressed', 'false')
    await expect(status(page, LINH, 'Vắng')).toHaveAttribute('aria-pressed', 'false')
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: null, [LINH.id]: null })
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: null, [LINH.id]: null })

    // Correct behaviour once the intended session has loaded: only session 2, only its own rows.
    await page.getByRole('button', { name: 'Tất cả có mặt' }).click()
    await status(page, LINH, 'Vắng').click()
    await saveAttendanceButton(page).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    expect(writes.map((w) => w.sessionId)).toEqual([2])
    expect(writes[0].body.items).toEqual([
      { memberId: AN.id, status: 'PRESENT' },
      { memberId: LINH.id, status: 'ABSENT' },
    ])
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: 'PRESENT', [LINH.id]: 'ABSENT' })
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: null, [LINH.id]: null })
    expect(pageErrors).toEqual([])
  })

  test('a pending "save incomplete attendance" confirmation of session A disappears when session B is selected', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))
    await status(page, AN, 'Có mặt').click()
    await saveAttendanceButton(page).click()
    const confirm = page.getByRole('alertdialog', { name: 'Xác nhận lưu điểm danh chưa đầy đủ' })
    await expect(confirm).toBeVisible()

    const delayed = await delayGet(page, 2, 'attendances', 3000)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await expect(confirm).toHaveCount(0)
    await delayed.released
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 0/2')
    expect(writes).toEqual([])
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: null, [LINH.id]: null })
  })

  test('result Save attempted while the next session is loading sends nothing; the intended result save afterwards is correct', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await seedAttendance(request, token, sessionId(1), [{ memberId: AN.id, status: 'PRESENT' }, { memberId: LINH.id, status: 'PRESENT' }])
    await seedAttendance(request, token, sessionId(2), [{ memberId: AN.id, status: 'PRESENT' }, { memberId: LINH.id, status: 'PRESENT' }])
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` }).click()
    await page.getByPlaceholder('Nhận xét nhanh về buổi tập của học viên...').first().fill('Ghi chú của buổi 1')
    await expect(page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` })).toHaveAttribute('aria-pressed', 'true')

    const delayed = await delayGet(page, 2, 'results', 4000)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    const attempt = await clickEvenIfDisabled(saveResultsButton(page))
    await page.waitForTimeout(800)
    expect(writes, `a write was sent while session 2 was loading: ${JSON.stringify(writes)}`).toEqual([])
    expect(attempt.wasDisabled).toBe(true)
    await expect(page.getByTestId('session-results-unavailable')).toBeVisible()
    await expect(page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` })).toHaveCount(0)

    await delayed.released
    await expect(page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` })).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByPlaceholder('Nhận xét nhanh về buổi tập của học viên...').first()).toHaveValue('')
    expect(await apiResults(request, token, sessionId(2))).toEqual({})
    expect(await apiResults(request, token, sessionId(1))).toEqual({})

    await page.getByRole('button', { name: `Mức hoàn thành 3 cho ${AN.name}` }).click()
    await saveResultsButton(page).click()
    await expect(page.getByText('Đã lưu kết quả buổi học').last()).toBeVisible()
    expect(writes.map((w) => `${w.kind}:${w.sessionId}`)).toEqual(['results:2'])
    expect(writes[0].body.items).toEqual([{ memberId: AN.id, completionLevel: 3, metrics: [] }])
    expect(await apiResults(request, token, sessionId(2))).toEqual({ [AN.id]: 3 })
    expect(await apiResults(request, token, sessionId(1))).toEqual({})
  })

  test('rapid A → B → C with out-of-order responses ends on C, never shows B, and a save writes C only', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await seedAttendance(request, token, sessionId(2), [{ memberId: AN.id, status: 'PRESENT' }, { memberId: LINH.id, status: 'ABSENT' }])
    await seedAttendance(request, token, sessionId(3), [{ memberId: AN.id, status: 'ABSENT' }, { memberId: LINH.id, status: 'LATE' }])
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))
    await status(page, AN, 'Có mặt').click()
    await status(page, LINH, 'Vắng').click()

    // B (session 2) answers LAST (5 s), C (session 3) answers first (1 s): the stale answer arrives after C was shown.
    const slowB = await delayGet(page, 2, 'attendances', 5000)
    const fastC = await delayGet(page, 3, 'attendances', 1000)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await page.getByLabel('Buổi học').selectOption(String(sessionId(3)))
    await clickEvenIfDisabled(saveAttendanceButton(page))
    await page.waitForTimeout(300)
    expect(writes, `a write was sent while session 3 was loading: ${JSON.stringify(writes)}`).toEqual([])
    await fastC.released
    await expect(status(page, AN, 'Vắng')).toHaveAttribute('aria-pressed', 'true')
    await expect(status(page, LINH, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')

    await slowB.released
    await page.waitForTimeout(700)
    // Session 2's late response (An present, Linh absent) must not replace what session 3 shows.
    await expect(page.getByLabel('Buổi học')).toHaveValue('3')
    await expect(status(page, AN, 'Vắng')).toHaveAttribute('aria-pressed', 'true')
    await expect(status(page, LINH, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')
    expect(writes).toEqual([])

    await status(page, AN, 'Có mặt').click()
    await saveAttendanceButton(page).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    expect(writes.map((w) => w.sessionId)).toEqual([3])
    expect(writes[0].body.items).toEqual([
      { memberId: AN.id, status: 'PRESENT' },
      { memberId: LINH.id, status: 'LATE' },
    ])
    expect(await apiAttendance(request, token, sessionId(3))).toEqual({ [AN.id]: 'PRESENT', [LINH.id]: 'LATE' })
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: 'PRESENT', [LINH.id]: 'ABSENT' })
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: null, [LINH.id]: null })
  })

  test('a failed load of the newly selected session leaves nothing editable; retry loads that session only', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await seedAttendance(request, token, sessionId(2), [{ memberId: AN.id, status: 'LATE' }, { memberId: LINH.id, status: 'LATE' }])
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))
    await status(page, AN, 'Có mặt').click()
    await status(page, LINH, 'Vắng').click()

    await page.route(`**/api/sessions/${sessionId(2)}/attendances`, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Lỗi giả lập khi tải buổi 2' } })
        : route.continue(),
    )
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await expect(page.getByRole('alert').filter({ hasText: 'Lỗi giả lập khi tải buổi 2' })).toBeVisible()
    await clickEvenIfDisabled(saveAttendanceButton(page))
    await page.waitForTimeout(600)
    expect(writes, `a write was sent after the load of session 2 failed: ${JSON.stringify(writes)}`).toEqual([])
    await expect(page.getByTestId('session-load-failed')).toBeVisible()
    await expect(attendanceRow(page, AN.name)).toHaveCount(0)
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await clickEvenIfDisabled(saveResultsButton(page))
    await page.waitForTimeout(400)
    expect(writes, `a result write was sent after the load of session 2 failed: ${JSON.stringify(writes)}`).toEqual([])
    await expect(page.getByTestId('session-results-unavailable')).toContainText('Không tải được')
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: null, [LINH.id]: null })

    await page.unroute(`**/api/sessions/${sessionId(2)}/attendances`)
    await page.getByRole('tab', { name: /^1\. Điểm danh/ }).click()
    await page.getByRole('button', { name: 'THỬ LẠI' }).click()
    await expect(status(page, AN, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')
    await expect(status(page, LINH, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')
    expect(writes).toEqual([])
  })

  test('a failed results request of the selected session does not show its attendance as editable either', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))
    await status(page, AN, 'Có mặt').click()
    await status(page, LINH, 'Vắng').click()
    await page.route(`**/api/sessions/${sessionId(3)}/results`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'x' } }) : route.continue(),
    )
    await page.getByLabel('Buổi học').selectOption(String(sessionId(3)))
    await expect(page.getByRole('alert').first()).toBeVisible()
    await clickEvenIfDisabled(saveAttendanceButton(page))
    await page.waitForTimeout(500)
    expect(writes, `a write was sent after the load of session 3 failed: ${JSON.stringify(writes)}`).toEqual([])
    await expect(page.getByTestId('session-load-failed')).toBeVisible()
    await expect(attendanceRow(page, AN.name)).toHaveCount(0)
    expect(await apiAttendance(request, token, sessionId(3))).toEqual({ [AN.id]: null, [LINH.id]: null })
  })

  test('a save response of session A that arrives after switching to B changes nothing on B (success and failure)', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await seedAttendance(request, token, sessionId(2), [{ memberId: AN.id, status: 'LATE' }, { memberId: LINH.id, status: 'ABSENT' }])
    const writes = recordWrites(page)
    const getsAfterSwitch: string[] = []
    await openWorkspace(page, sessionId(1))
    await status(page, AN, 'Có mặt').click()
    await status(page, LINH, 'Có mặt').click()

    // The request reaches the backend at once; only the RESPONSE is held back for 3.5 s.
    let mode: 'success' | 'failure' = 'success'
    await page.route(`**/api/sessions/${sessionId(1)}/attendances`, async (route) => {
      if (route.request().method() !== 'PUT') return route.continue()
      const real = await route.fetch()
      await sleep(3500)
      if (mode === 'success') await route.fulfill({ response: real })
      else await route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Lỗi muộn của buổi 1' } })
    })
    await saveAttendanceButton(page).click()
    await expect.poll(() => writes.length).toBe(1)
    page.on('request', (req) => {
      if (req.method() === 'GET' && /\/api\/sessions\/\d+\//.test(req.url())) getsAfterSwitch.push(new URL(req.url()).pathname)
    })
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await expect(status(page, AN, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')

    // Session 2 is fully usable while session 1's save is still pending.
    await expect(saveAttendanceButton(page)).toBeEnabled()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible({ timeout: 10_000 })
    await page.waitForTimeout(500)
    await expect(page.getByLabel('Buổi học')).toHaveValue('2')
    await expect(status(page, AN, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')
    await expect(status(page, LINH, 'Vắng')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(getsAfterSwitch.filter((p) => p.includes(`/sessions/${sessionId(1)}/`))).toEqual([])
    expect(writes.map((w) => w.sessionId)).toEqual([1])
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: 'PRESENT', [LINH.id]: 'PRESENT' })
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: 'LATE', [LINH.id]: 'ABSENT' })

    // Failure variant: session 1 is saved by the backend but its response says "failed" after the switch.
    mode = 'failure'
    await page.getByLabel('Buổi học').selectOption(String(sessionId(1)))
    await expect(status(page, AN, 'Có mặt')).toHaveAttribute('aria-pressed', 'true')
    await status(page, AN, 'Vắng').click()
    await saveAttendanceButton(page).click()
    await expect.poll(() => writes.length).toBe(2)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await expect(status(page, AN, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(4500)
    await expect(page.getByRole('alert').filter({ hasText: 'Lỗi muộn của buổi 1' })).toHaveCount(0)
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 2/2')
    expect(writes.map((w) => w.sessionId)).toEqual([1, 1])
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: 'LATE', [LINH.id]: 'ABSENT' })
  })

  test('a result-save response of session A that arrives after switching to B does not rewrite B\'s rows', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await seedAttendance(request, token, sessionId(1), [{ memberId: AN.id, status: 'PRESENT' }, { memberId: LINH.id, status: 'PRESENT' }])
    await seedAttendance(request, token, sessionId(2), [{ memberId: AN.id, status: 'PRESENT' }, { memberId: LINH.id, status: 'PRESENT' }])
    await seedResults(request, token, sessionId(2), [{ memberId: AN.id, completionLevel: 2 }])
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1))
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await page.getByRole('button', { name: `Mức hoàn thành 5 cho ${AN.name}` }).click()
    await page.route(`**/api/sessions/${sessionId(1)}/results`, async (route) => {
      if (route.request().method() !== 'PUT') return route.continue()
      const real = await route.fetch()
      await sleep(3500)
      await route.fulfill({ response: real })
    })
    await saveResultsButton(page).click()
    await expect.poll(() => writes.length).toBe(1)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await expect(page.getByRole('button', { name: `Mức hoàn thành 2 cho ${AN.name}` })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('Đã lưu kết quả buổi học').last()).toBeVisible({ timeout: 10_000 })
    await page.waitForTimeout(500)
    await expect(page.getByRole('button', { name: `Mức hoàn thành 2 cho ${AN.name}` })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('button', { name: `Mức hoàn thành 5 cho ${AN.name}` })).toHaveAttribute('aria-pressed', 'false')
    expect(await apiResults(request, token, sessionId(1))).toEqual({ [AN.id]: 5 })
    expect(await apiResults(request, token, sessionId(2))).toEqual({ [AN.id]: 2 })
    expect(writes.map((w) => `${w.kind}:${w.sessionId}`)).toEqual(['results:1'])
  })
})

test.describe('NEW-8 session switching — Receptionist on-behalf (R09, same workspace)', () => {
  test('attendance Save during the next session\'s loading sends nothing; the save afterwards writes only that session', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1), SEEDED_ACCOUNTS.receptionist, '/reception/attendance')
    await status(page, AN, 'Có mặt').click()
    await status(page, LINH, 'Vắng').click()

    const delayed = await delayGet(page, 2, 'attendances', 4000)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await clickEvenIfDisabled(saveAttendanceButton(page))
    await page.waitForTimeout(800)
    expect(writes, `a write was sent while session 2 was loading: ${JSON.stringify(writes)}`).toEqual([])
    await expect(page.getByTestId('session-loading')).toBeVisible()

    await delayed.released
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 0/2')
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: null, [LINH.id]: null })

    await status(page, AN, 'Đi trễ').click()
    await status(page, LINH, 'Có mặt').click()
    await saveAttendanceButton(page).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    expect(writes.map((w) => w.sessionId)).toEqual([2])
    expect(await apiAttendance(request, token, sessionId(2))).toEqual({ [AN.id]: 'LATE', [LINH.id]: 'PRESENT' })
    expect(await apiAttendance(request, token, sessionId(1))).toEqual({ [AN.id]: null, [LINH.id]: null })
  })

  test('rapid A → B → C out of order ends on C in the reception portal', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    await seedAttendance(request, token, sessionId(3), [{ memberId: AN.id, status: 'ABSENT' }, { memberId: LINH.id, status: 'LATE' }])
    const writes = recordWrites(page)
    await openWorkspace(page, sessionId(1), SEEDED_ACCOUNTS.receptionist, '/reception/attendance')
    await status(page, AN, 'Có mặt').click()
    const slowB = await delayGet(page, 2, 'attendances', 4500)
    const fastC = await delayGet(page, 3, 'attendances', 800)
    await page.getByLabel('Buổi học').selectOption(String(sessionId(2)))
    await page.getByLabel('Buổi học').selectOption(String(sessionId(3)))
    await fastC.released
    await expect(status(page, AN, 'Vắng')).toHaveAttribute('aria-pressed', 'true')
    await slowB.released
    await page.waitForTimeout(600)
    await expect(page.getByLabel('Buổi học')).toHaveValue('3')
    await expect(status(page, AN, 'Vắng')).toHaveAttribute('aria-pressed', 'true')
    await expect(status(page, LINH, 'Đi trễ')).toHaveAttribute('aria-pressed', 'true')
    expect(writes).toEqual([])
  })
})
