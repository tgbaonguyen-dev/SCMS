import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { getSystemSetting, setSystemSetting } from '../../helpers/integration/db.ts'
import {
  E2E_API_BASE_URL,
  E2E_DEMO_PASSWORD,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX, sessionId } from '../../helpers/integration/fixtures.ts'
import { chooseOption, listOptionNames, selectTrigger } from '../../helpers/base-ui-select.ts'
import { openQuickSessionPicker, pickClass, pickSession } from '../../helpers/integration/coach-ui.ts'
import { arrangeSession, resetSessions } from '../../helpers/integration/session-state.ts'

/**
 * Real-API tests (no route interception) for the Coach attendance / session-result workspace.
 *
 * Prerequisite: applied by the preflight (e2e/fixtures/c03-session-prep.sql) inside the database owned by `npm run test:integration`.
 * It puts sessions 1-3 of class 1 on "today" (already started, before the cutoff), enrols a second
 * member and clears their attendance. Each test consumes its own session, so re-run the fixture
 * before re-running the suite. Session 4 stays in the future for the "not started" lock test.
 */

const AN = FX.an
const LINH = FX.linh

function apiToken(request: APIRequestContext, email: string): Promise<string> {
  return getApiToken(request, email)
}

interface AttendanceBody {
  isEditable: boolean
  items: Array<{ memberId: number; status: string | null }>
}
interface ResultsBody {
  items: Array<{ memberId: number; completionLevel: number | null; notes?: string | null; metrics: Array<{ unit?: string }> }>
}

async function getAttendance(request: APIRequestContext, token: string, sessionId: number) {
  const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/attendances`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()) as AttendanceBody
}

async function getResults(request: APIRequestContext, token: string, sessionId: number) {
  const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId}/results`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()) as ResultsBody
}

/** Fails (never skips) with a precise diagnostic when the C03 fixture is missing or already consumed. */
async function requireFreshSession(request: APIRequestContext, token: string, sessionId: number) {
  const att = await getAttendance(request, token, sessionId)
  expect(
    att.isEditable && att.items.length >= 2 && att.items.every((i) => i.status === null),
    `Session ${sessionId} is not fresh/editable (editable=${att.isEditable}, statuses=${att.items.map((i) => i.status).join(',')}). ` +
      'Re-run the e2e preflight (it rebuilds fixtures) or frontend/e2e/fixtures/c03-session-prep.sql.',
  ).toBe(true)
}

async function openWorkspace(page: Page, sessionId: number) {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await page.goto('/coach/sessions')
  // The first class in the list is not necessarily the one under test.
  await pickClass(page, FX.classLabel)
  await pickSession(page, sessionId)
  await expect(page.getByTestId('attendance-progress')).toBeVisible()
}

function attendanceRow(page: Page, name: string) {
  return page.getByRole('row').filter({ hasText: name })
}

test.describe('C03 attendance & results — real API', () => {
  // Every test starts from fresh sessions #1-#3 and leaves them fresh for the other session specs; a test that needs
  // a state another test used to leave behind arranges it itself (arrangeSession), so no test depends on the order.
  test.beforeEach(() => resetSessions())
  test.afterEach(() => resetSessions())

  test('unmarked members stay null: partial save asks for confirmation and keeps the rest unmarked', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    await requireFreshSession(request, token, sessionId(2))
    const pageErrors = trackPageErrors(page)

    await openWorkspace(page, sessionId(2))
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 0/2')
    // No row is silently pre-selected as present.
    await expect(attendanceRow(page, AN.name).getByRole('button', { name: 'Có mặt' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await expect(attendanceRow(page, LINH.name).getByText('Chưa điểm danh')).toBeVisible()
    // The unsupported attendance "note" column is gone.
    await expect(page.getByRole('columnheader', { name: 'Ghi chú' })).toHaveCount(0)

    await attendanceRow(page, AN.name).getByRole('button', { name: 'Có mặt' }).click()
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()

    const confirm = page.getByRole('alertdialog', { name: 'Xác nhận lưu điểm danh chưa đầy đủ' })
    await expect(confirm).toContainText('Còn 1 học viên chưa được điểm danh')
    // Nothing was sent yet.
    expect((await getAttendance(request, token, sessionId(2))).items.every((i) => i.status === null)).toBe(true)

    await confirm.getByRole('button', { name: 'Lưu 1 học viên' }).click()
    // The progress line shows local drafts, so wait for the server-side save before reading the API.
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 1/2')

    const after = await getAttendance(request, token, sessionId(2))
    expect(after.items.find((i) => i.memberId === AN.id)?.status).toBe('PRESENT')
    expect(after.items.find((i) => i.memberId === LINH.id)?.status).toBeNull()

    await page.reload()
    await pickClass(page, FX.classLabel)
    await pickSession(page, sessionId(2))
    await expect(attendanceRow(page, LINH.name).getByText('Chưa điểm danh')).toBeVisible()
    expect(pageErrors).toEqual([])
  })

  test('results are submitted only for attended members; unit is validated before any request', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    await requireFreshSession(request, token, sessionId(3))

    const resultPuts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/api/sessions/${sessionId(3)}/results`)) {
        resultPuts.push(req.url())
      }
    })

    await openWorkspace(page, sessionId(3))
    await page.getByRole('button', { name: 'Tất cả có mặt' }).click()
    await expect(attendanceRow(page, LINH.name).getByRole('button', { name: 'Có mặt' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await attendanceRow(page, LINH.name).getByRole('button', { name: 'Vắng' }).click()
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
    // Fully marked, so no confirmation step.
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 2/2')

    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await expect(page.getByText(AN.name, { exact: true })).toBeVisible()
    // The absent member has no result card at all.
    await expect(page.getByText(LINH.name, { exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` }).click()
    await page.getByRole('button', { name: '+ Thêm chỉ số' }).click()
    await page.getByPlaceholder('Tên chỉ số (VD: Plank)').fill('Plank')
    await page.getByPlaceholder('Giá trị (VD: 90)').fill('90')
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()

    await expect(page.getByText('Nhập đơn vị cho chỉ số.').first()).toBeVisible()
    expect(resultPuts).toHaveLength(0)

    await page.getByPlaceholder('Đơn vị (VD: giây)').fill('giây')
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect.poll(() => resultPuts.length).toBe(1)
    await expect(page.getByText('Đã lưu kết quả buổi học').last()).toBeVisible()

    const results = await getResults(request, token, sessionId(3))
    expect(results.items.find((i) => i.memberId === AN.id)?.completionLevel).toBe(4)
    expect(results.items.find((i) => i.memberId === AN.id)?.metrics[0]?.unit).toBe('giây')
    expect(results.items.find((i) => i.memberId === LINH.id)?.completionLevel).toBeNull()
  })

  test('a member with a stored result cannot be changed to absent (PR #122): the save is refused with a clear error and nothing changes; valid updates still save', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    await requireFreshSession(request, token, sessionId(1))

    await openWorkspace(page, sessionId(1))
    await page.getByRole('button', { name: 'Tất cả có mặt' }).click()
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    await expect(page.getByTestId('attendance-progress')).toContainText('Đã đánh dấu 2/2')

    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await page.getByRole('button', { name: `Mức hoàn thành 3 cho ${LINH.name}` }).click()
    await page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` }).click()
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect
      .poll(async () => (await getResults(request, token, sessionId(1))).items.map((i) => i.completionLevel))
      .toEqual([4, 3])

    // Guard test (real backend, captured payload): Linh is marked absent ON SCREEN only (not saved), so the
    // server still holds PRESENT. The submitted results must still exclude her, and her stored result stays.
    await page.getByRole('tab', { name: /^1\. Điểm danh/ }).click()
    await attendanceRow(page, LINH.name).getByRole('button', { name: 'Vắng' }).click()
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await page.getByRole('button', { name: `Mức hoàn thành 5 cho ${AN.name}` }).click()
    const putBodies: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/api/sessions/${sessionId(1)}/results`)) putBodies.push(req.postData() ?? '')
    })
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect.poll(() => putBodies.length).toBe(1)
    const submitted = JSON.parse(putBodies[0]) as { items: Array<{ memberId: number; completionLevel: number }> }
    expect(submitted.items.map((i) => i.memberId)).toEqual([AN.id])
    await expect
      .poll(async () => (await getResults(request, token, sessionId(1))).items.map((i) => i.completionLevel))
      .toEqual([5, 3])

    // PR #122: a member who already has a session result cannot be changed to ABSENT. The coach tries to save Linh's absence
    // (draft still on screen): the backend refuses with a business error, and nothing stored changes.
    const attendanceBefore = await getAttendance(request, token, sessionId(1))
    const resultsBefore = await getResults(request, token, sessionId(1))
    expect(attendanceBefore.items.find((i) => i.memberId === LINH.id)?.status).toBe('PRESENT')
    await page.getByRole('tab', { name: /^1\. Điểm danh/ }).click()
    const refused = page.waitForResponse(
      (res) => res.request().method() === 'PUT' && res.url().includes(`/api/sessions/${sessionId(1)}/attendances`),
    )
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
    const refusal = await refused
    expect(refusal.status()).toBe(400)
    const refusalBody = (await refusal.json()) as { code?: string; message?: string }
    expect(refusalBody.code).toBe('BUSINESS_RULE_VIOLATION')
    expect(refusalBody.message).toBe(`Học viên mã ${LINH.id} đã có kết quả buổi học, không thể đổi điểm danh sang Vắng.`)

    // The coach sees an understandable error (member name, what happened, what to do), not an internal number or a silent no-op.
    const banner = page.getByRole('alert').filter({ hasText: 'Thông báo lỗi' }).first()
    await expect(banner).toBeVisible()
    await expect(banner).toContainText(`${LINH.name} đã có kết quả buổi học nên không thể đổi điểm danh sang Vắng`)
    await expect(banner).toContainText('Điểm danh chưa được lưu')
    await expect(banner).not.toContainText(`mã ${LINH.id}`)
    await expect(page.getByText('Đã lưu điểm danh buổi học')).toHaveCount(0)
    // The draft stays on screen so the coach can correct it, and nothing stored was touched.
    await expect(attendanceRow(page, LINH.name).getByRole('button', { name: 'Vắng' })).toHaveAttribute('aria-pressed', 'true')
    expect(await getAttendance(request, token, sessionId(1))).toEqual(attendanceBefore)
    expect(await getResults(request, token, sessionId(1))).toEqual(resultsBefore)

    // The same rule through the API directly: a refused batch changes nothing, even for members that are valid in it.
    const direct = await request.put(`${E2E_API_BASE_URL}/api/sessions/${sessionId(1)}/attendances`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { items: [{ memberId: AN.id, status: 'LATE' }, { memberId: LINH.id, status: 'ABSENT' }] },
    })
    expect(direct.status()).toBe(400)
    expect(await getAttendance(request, token, sessionId(1))).toEqual(attendanceBefore)

    // Valid updates keep working: the coach corrects the draft to Late and saves; Linh's result is preserved.
    await attendanceRow(page, LINH.name).getByRole('button', { name: 'Đi trễ' }).click()
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    await expect
      .poll(async () => (await getAttendance(request, token, sessionId(1))).items.find((i) => i.memberId === LINH.id)?.status)
      .toBe('LATE')
    expect(await getResults(request, token, sessionId(1))).toEqual(resultsBefore)
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` }).click()
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect
      .poll(async () => (await getResults(request, token, sessionId(1))).items.map((i) => i.completionLevel))
      .toEqual([4, 3])
    expect(putBodies.length).toBe(2)
  })

  test('a future session is locked with a "not started" explanation and cannot be saved', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    const att = await getAttendance(request, token, sessionId(4))
    expect(att.isEditable, 'Session 4 must stay in the future for this test').toBe(false)

    await openWorkspace(page, sessionId(4))
    await expect(page.getByTestId('session-lock-reason')).toContainText('Chưa đến giờ học')
    await expect(page.getByRole('button', { name: 'LƯU ĐIỂM DANH' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Tất cả có mặt' })).toBeDisabled()
  })

  test('a substitute coach sees the class, and other coaches’ sessions are read-only', async ({
    page,
    request,
  }) => {
    const managerToken = await apiToken(request, SEEDED_ACCOUNTS.manager.email)
    const hoaId = FX.otherCoach.id
    const minhId = FX.coach.id
    const sub = await request.post(`${E2E_API_BASE_URL}/api/sessions/${sessionId(4)}/substitute-coach`, {
      headers: { Authorization: `Bearer ${managerToken}` },
      data: { substituteCoachId: hoaId, reason: 'E2E substitute coverage' },
    })
    expect(sub.ok(), `Cannot arrange a substitute session (HTTP ${sub.status()})`).toBe(true)

    try {
      await loginCached(page, {
        email: 'coach.hoa@kinetra.local',
        password: E2E_DEMO_PASSWORD,
        homePath: '/coach',
      })
      await page.goto('/coach/sessions')
      await openQuickSessionPicker(page)
      const classSelect = selectTrigger(page, 'Lớp học')
      const classNames = await listOptionNames(classSelect)
      expect(classNames.filter((name) => name.includes('Bơi Ếch Cơ Bản K01'))).toHaveLength(1)
      await chooseOption(classSelect, FX.classLabel)

      const sessionSelect = selectTrigger(page, 'Buổi học')
      // Minh's own sessions are labelled and locked; the substituted one is not.
      const sessionNames = await listOptionNames(sessionSelect)
      expect(sessionNames.filter((name) => name.includes('Trần Quang Minh phụ trách')).length).toBeGreaterThanOrEqual(1)
      await pickSession(page, sessionId(1))
      await expect(page.getByTestId('session-lock-reason')).toContainText('huấn luyện viên khác phụ trách')
      await expect(page.getByRole('button', { name: 'LƯU ĐIỂM DANH' })).toBeDisabled()
    } finally {
      await request.post(`${E2E_API_BASE_URL}/api/sessions/${sessionId(4)}/substitute-coach`, {
        headers: { Authorization: `Bearer ${managerToken}` },
        data: { substituteCoachId: minhId, reason: 'E2E restore original coach' },
      })
    }
  })

  test('"mark the rest present" fills only unmarked rows and keeps Absent/Late choices already made', async ({ page, request }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    // Precondition built here (not inherited from another test): An saved as PRESENT and Linh still unmarked (null).
    await arrangeSession(request, token, 2, { attendance: [{ memberId: AN.id, status: 'PRESENT' }] })
    const att = await getAttendance(request, token, sessionId(2))
    expect(att.items.map((i) => i.status)).toEqual(['PRESENT', null])
    await openWorkspace(page, sessionId(2))
    await attendanceRow(page, AN.name).getByRole('button', { name: 'Vắng' }).click()
    const rest = page.getByRole('button', { name: /Số còn lại có mặt/ })
    await expect(rest).toHaveText('Số còn lại có mặt (1)')
    await expect(rest).toBeEnabled()
    await rest.click()
    await expect(attendanceRow(page, LINH.name).getByRole('button', { name: 'Có mặt' })).toHaveAttribute('aria-pressed', 'true')
    // The explicit choice made for An is not overwritten.
    await expect(attendanceRow(page, AN.name).getByRole('button', { name: 'Vắng' })).toHaveAttribute('aria-pressed', 'true')
    await expect(rest).toBeDisabled()
  })

  // M4: a non-default cutoff configuration must never be contradicted by a hardcoded time on screen.
  test('with a non-default cutoff (00:01) the page shows no fixed "23:59" and explains the expired deadline', async ({ page, request }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    expect(getSystemSetting('training.attendance_cutoff_time')).toBe('23:59')
    setSystemSetting('training.attendance_cutoff_time', '00:01')
    try {
      expect((await getAttendance(request, token, sessionId(3))).isEditable, 'cutoff 00:01 must lock session 3 for the coach').toBe(false)
      await openWorkspace(page, sessionId(3))
      await expect(page.getByTestId('session-lock-reason')).toContainText('quá hạn chốt')
      await expect(page.locator('body')).not.toContainText('23:59')
      await expect(page.getByRole('button', { name: 'LƯU ĐIỂM DANH' })).toBeDisabled()
    } finally {
      setSystemSetting('training.attendance_cutoff_time', '23:59')
    }
    expect(getSystemSetting('training.attendance_cutoff_time')).toBe('23:59')
  })

  // NEW-3. Precondition built by the test: session 3 with An present (scored) and Linh absent.
  test('a note typed for a present member without a score is kept (not lost, not invented) when other results are saved', async ({ page, request }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    await arrangeSession(request, token, 3, {
      attendance: [{ memberId: AN.id, status: 'PRESENT' }, { memberId: LINH.id, status: 'ABSENT' }],
      results: [{ memberId: AN.id, completionLevel: 4 }],
    })
    const NOTE = 'Ghi chu cho Linh khi chua cham diem'
    const noteBoxes = () => page.getByPlaceholder('Nhận xét nhanh về buổi tập của học viên...')

    await openWorkspace(page, sessionId(3))
    await attendanceRow(page, LINH.name).getByRole('button', { name: 'Có mặt' }).click()
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await expect(noteBoxes()).toHaveCount(2)

    await noteBoxes().nth(1).fill(NOTE) // Linh: note but no score
    await page.getByRole('button', { name: `Mức hoàn thành 5 cho ${AN.name}` }).click()
    const puts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'PUT' && req.url().includes(`/api/sessions/${sessionId(3)}/results`)) puts.push(req.postData() ?? '')
    })
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect.poll(() => puts.length).toBe(1)
    // The request leaving the browser is not the server having stored it: wait for the success message before reading the API.
    await expect(page.getByText('Đã lưu kết quả buổi học').last()).toBeVisible()
    // Only the scored member is submitted: no fabricated score for Linh.
    expect((JSON.parse(puts[0]) as { items: Array<{ memberId: number }> }).items.map((i) => i.memberId)).toEqual([AN.id])
    await expect(page.getByTestId('c03-unsaved-drafts')).toContainText(LINH.name)
    await expect(noteBoxes().nth(1)).toHaveValue(NOTE)
    let results = await getResults(request, token, sessionId(3))
    expect(results.items.find((i) => i.memberId === AN.id)?.completionLevel).toBe(5)
    expect(results.items.find((i) => i.memberId === LINH.id)?.completionLevel ?? null).toBeNull()

    // A failed request keeps the whole draft (note and the new score) and says nothing was saved.
    await page.getByRole('button', { name: `Mức hoàn thành 3 cho ${LINH.name}` }).click()
    let failOnce = true
    await page.route(`**/api/sessions/${sessionId(3)}/results`, (route) => {
      if (route.request().method() === 'PUT' && failOnce) {
        failOnce = false
        return route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Máy chủ gặp sự cố.' } })
      }
      return route.continue()
    })
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect(page.getByText('Máy chủ gặp sự cố.').first()).toBeVisible()
    await expect(noteBoxes().nth(1)).toHaveValue(NOTE)
    await expect(page.getByRole('button', { name: `Mức hoàn thành 3 cho ${LINH.name}` })).toHaveAttribute('aria-pressed', 'true')
    results = await getResults(request, token, sessionId(3))
    expect(results.items.find((i) => i.memberId === LINH.id)?.completionLevel ?? null).toBeNull()

    // Once the score is given and the request succeeds, the note is stored with it and the warning disappears.
    await page.getByRole('button', { name: 'LƯU KẾT QUẢ BUỔI HỌC' }).click()
    await expect.poll(async () => (await getResults(request, token, sessionId(3))).items.find((i) => i.memberId === LINH.id)?.completionLevel).toBe(3)
    results = await getResults(request, token, sessionId(3))
    expect(results.items.find((i) => i.memberId === LINH.id)?.notes).toBe(NOTE)
    await expect(page.getByTestId('c03-unsaved-drafts')).toHaveCount(0)
    await expect(noteBoxes().nth(1)).toHaveValue(NOTE)
  })

  // Regression found while verifying round 2: drafts typed in one session leaked into the next session that was opened.
  test('result drafts typed for one session are never inherited by another session', async ({ page, request }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    // Preconditions built by the test: session 1 holds An's stored result (level 4, no note) and session 3 holds An's level 5.
    await arrangeSession(request, token, 1, { attendance: [{ memberId: AN.id, status: 'PRESENT' }], results: [{ memberId: AN.id, completionLevel: 4 }] })
    await arrangeSession(request, token, 3, { attendance: [{ memberId: AN.id, status: 'PRESENT' }], results: [{ memberId: AN.id, completionLevel: 5 }] })
    const stored = await getResults(request, token, sessionId(1))
    expect(stored.items.find((i) => i.memberId === AN.id)?.completionLevel).toBe(4)
    const DRAFT = 'NHAP-DANG-DO-CUA-BUOI-3'

    await openWorkspace(page, sessionId(3))
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    const an = () => page.getByPlaceholder('Nhận xét nhanh về buổi tập của học viên...').nth(0)
    await an().fill(DRAFT)
    await expect(an()).toHaveValue(DRAFT)

    await pickSession(page, sessionId(1))
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    // Session 1 shows what the server stores for it, not the other session's draft.
    await expect(page.getByRole('button', { name: `Mức hoàn thành 4 cho ${AN.name}` })).toHaveAttribute('aria-pressed', 'true')
    await expect(an()).toHaveValue('')
    await expect(page.locator('body')).not.toContainText(DRAFT)
  })
})
