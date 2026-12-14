import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { setSystemSetting } from '../../helpers/integration/db.ts'
import { resetSessions } from '../../helpers/integration/session-state.ts'
import { createRecommendation } from '../../helpers/integration/ai.ts'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX, sessionId } from '../../helpers/integration/fixtures.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'
import { datePickerTrigger, expectDateValue } from '../../helpers/date-picker.ts'
import { aiTargetPlanSelect, NEW_PLAN_OPTION, pickClass, pickSession } from '../../helpers/integration/coach-ui.ts'

/**
 * FR-4.11 (PR #85 review): the Manager is read-only on the Coach screens C05, C06 and the C07 entry points of C03, while
 * the Manager and Receptionist keep their legitimate attendance/result permissions on the shared session workspace.
 *
 * The primary evidence is the list of OUTGOING write requests recorded in the browser: an unauthorized role must not even
 * send them (a backend 403 would also be a "pass" for a weaker test). Controls are asserted absent, never only disabled.
 */
const AN = FX.an
const LINH = FX.linh
const CLASS_LABEL = FX.classLabel

test.describe.configure({ mode: 'serial', timeout: 180_000 })

/** Every write the page sends to the API except authentication housekeeping. */
function recordWrites(page: Page): string[] {
  const writes: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/auth/') && !['GET', 'HEAD', 'OPTIONS'].includes(req.method())) {
      writes.push(`${req.method()} ${url.pathname}`)
    }
  })
  return writes
}

const attendanceRow = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })

async function coachToken(request: APIRequestContext) {
  return getApiToken(request, SEEDED_ACCOUNTS.coach.email)
}

test.describe('C05 — AI recommendations', () => {
  test('Manager reads history and details but cannot request or apply AI (no control, no request)', async ({ page, request }) => {
    const tk = await coachToken(request)
    await createRecommendation(request, tk)
    const pageErrors = trackPageErrors(page)
    const writes = recordWrites(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/coach/ai-recommendations')

    // The request form is replaced by a read-only notice.
    await expect(page.getByTestId('ai-readonly-request')).toBeVisible()
    await expect(page.getByRole('button', { name: /GỬI YÊU CẦU GỢI Ý AI/ })).toHaveCount(0)
    await expect(page.getByLabel(/Lớp phụ trách/)).toHaveCount(0)

    // Authorized read-only access is kept: history and the details of a recommendation.
    await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
    await expect(page.getByTestId('ai-history-item').first()).toBeVisible()
    await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).first().click()
    await expect(page.getByText(/Duyệt, sửa hoặc xóa bài tập/i)).toBeVisible()
    // The reason of each exercise is now labelled "Ghi chú:" (same field, `reason`); the read-only access to it is what is checked.
    await expect(page.getByText(/Ghi chú:/).first()).toBeVisible()

    // No mutation control of the details view is offered.
    await expect(page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ })).toHaveCount(0)
    await expect(page.getByLabel(/Kế hoạch đích/)).toHaveCount(0)
    await expect(page.getByRole('button', { name: '+ THÊM BÀI TẬP' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'BỎ TOÀN BỘ GỢI Ý' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'SỬA', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'XÓA', exact: true })).toHaveCount(0)
    expect(writes, `the Manager sent write requests: ${JSON.stringify(writes)}`).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('Coach keeps the request form and the apply controls', async ({ page, request }) => {
    const tk = await coachToken(request)
    await createRecommendation(request, tk)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await expect(page.getByRole('button', { name: /GỬI YÊU CẦU GỢI Ý AI/ })).toBeVisible()
    await expect(page.getByTestId('ai-readonly-request')).toHaveCount(0)
    await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
    await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).first().click()
    await expect(page.getByLabel(/Kế hoạch đích/)).toBeVisible()
    await expect(page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ })).toBeVisible()
    await expect(page.getByRole('button', { name: '+ THÊM BÀI TẬP' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'SỬA', exact: true }).first()).toBeVisible()
    // (The working apply/request flows of the Coach are covered by coach-ai-recommendations / coach-ai-concurrency.)
  })
})

test.describe('C06 — member profile', () => {
  test('Manager reads notes and measurements but cannot send a message, write a note or a measurement', async ({ page, request }) => {
    const tk = await coachToken(request)
    const headers = { Authorization: `Bearer ${tk}` }
    const note = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes`, {
      headers,
      data: { memberId: AN.id, content: 'Nhận xét của HLV cho kiểm tra quyền chỉ xem' },
    })
    expect(note.status()).toBe(201)
    const noteId = ((await note.json()) as { id: number }).id
    const measure = await request.post(`${E2E_API_BASE_URL}/api/members/${AN.id}/body-measurements`, {
      headers,
      data: { measuredOn: '2026-12-07', method: 'BODY_COMPOSITION', weightKg: 70.5 },
    })
    expect(measure.status()).toBe(201)
    const measureId = ((await measure.json()) as { id: number }).id
    const writes = recordWrites(page)
    const pageErrors = trackPageErrors(page)

    try {
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/coach/member-profile')
      await chooseOption(selectTrigger(page, 'Lớp học'), FX.className)
      await expect(page.getByRole('heading', { name: /Nguyễn Văn An/ })).toBeVisible()

      // C07 entry point of the page header.
      await expect(page.getByRole('button', { name: /Gửi tin \/ BTVN riêng/ })).toHaveCount(0)

      // Notes: readable, no creation form, no edit/delete.
      await expect(page.getByText('Nhận xét của HLV cho kiểm tra quyền chỉ xem')).toBeVisible()
      await expect(page.getByPlaceholder('Viết nhận xét tiến độ cho học viên...')).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Thêm nhận xét tiến độ' })).toHaveCount(0)
      await expect(page.getByTestId('c06-readonly-notes')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sửa', exact: true })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toHaveCount(0)

      // Measurements: readable, no creation form, no edit/delete even though the API marks the row editable.
      await page.getByRole('button', { name: /^Chỉ số cơ thể/ }).click()
      await expect(page.getByTestId('c06-readonly-measurements')).toBeVisible()
      await expect(page.getByTestId('measure-weightKg')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /Lưu lần đo|Cập nhật lần đo/ })).toHaveCount(0)
      await expect(page.getByRole('cell', { name: '70.5 kg' })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sửa', exact: true })).toHaveCount(0)
      await expect(page.getByRole('button', { name: 'Xóa', exact: true })).toHaveCount(0)
      await expect(page.getByText('Chỉ xem').first()).toBeVisible()

      expect(writes, `the Manager sent write requests: ${JSON.stringify(writes)}`).toEqual([])
      expect(pageErrors).toEqual([])
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/progress-notes/${noteId}`, { headers })
      await request.delete(`${E2E_API_BASE_URL}/api/body-measurements/${measureId}`, { headers })
    }
  })

  test('Coach keeps every authorized C06 control', async ({ page, request }) => {
    const tk = await coachToken(request)
    const headers = { Authorization: `Bearer ${tk}` }
    const measure = await request.post(`${E2E_API_BASE_URL}/api/members/${AN.id}/body-measurements`, {
      headers,
      data: { measuredOn: '2026-12-07', method: 'BODY_COMPOSITION', weightKg: 71 },
    })
    expect(measure.status()).toBe(201)
    const measureId = ((await measure.json()) as { id: number }).id
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/member-profile')
      await chooseOption(selectTrigger(page, 'Lớp học'), FX.className)
      await expect(page.getByRole('heading', { name: /Nguyễn Văn An/ })).toBeVisible()
      await expect(page.getByRole('button', { name: /Gửi tin \/ BTVN riêng/ })).toBeVisible()
      await expect(page.getByPlaceholder('Viết nhận xét tiến độ cho học viên...')).toBeVisible()

      await page.getByRole('button', { name: /^Chỉ số cơ thể/ }).click()
      await expect(page.getByTestId('measure-weightKg')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sửa', exact: true }).first()).toBeVisible()
      await expect(page.getByRole('button', { name: 'Xóa', exact: true }).first()).toBeVisible()
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/body-measurements/${measureId}`, { headers })
    }
  })
})

test.describe('C03 → C07 and the shared session workspace', () => {
  test.beforeEach(() => resetSessions())
  test.afterEach(() => resetSessions())

  test('Manager cannot reach C07 from C03 (no button, no modal, no request) but sees the messages read-only', async ({ page, request }) => {
    const tk = await coachToken(request)
    const posted = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages`, {
      headers: { Authorization: `Bearer ${tk}` },
      data: { title: 'BTVN kiểm tra hạn nộp', content: 'Nội dung bài tập', isHomework: true, dueDate: '2099-12-31', sendEmail: false },
    })
    expect(posted.status(), `cannot seed the homework message (HTTP ${posted.status()})`).toBe(201)
    const writes = recordWrites(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/coach/sessions')
    await pickClass(page, CLASS_LABEL)
    await pickSession(page, sessionId(1))
    await expect(page.getByTestId('attendance-progress')).toBeVisible()

    // The shared workspace stays usable: attendance rows and the Manager lock explanation are there.
    await expect(attendanceRow(page, AN.name)).toBeVisible()
    await expect(page.getByTestId('session-lock-reason')).toBeVisible()
    // No C07 entry point anywhere: header, results step, messages step.
    await expect(page.getByRole('button', { name: /GỬI BTVN/ })).toHaveCount(0)
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await expect(page.getByRole('button', { name: /Gửi BTVN \/ Thông báo/ })).toHaveCount(0)
    await page.getByRole('tab', { name: /^3\. Tin/ }).click()
    await expect(page.getByRole('button', { name: /GỬI THÔNG BÁO/ })).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // Read-only list of messages, with the due date in Vietnamese format.
    await expect(page.getByText('BTVN kiểm tra hạn nộp')).toBeVisible()
    await expect(page.getByText(/Hạn nộp: 31\/12\/2099/)).toBeVisible()
    await expect(page.locator('body')).not.toContainText('2099-12-31')
    expect(writes, `the Manager sent write requests: ${JSON.stringify(writes)}`).toEqual([])
  })

  test('Manager keeps the legitimate after-cutoff attendance correction (with a reason)', async ({ page, request }) => {
    const tk = await coachToken(request)
    setSystemSetting('training.attendance_cutoff_time', '00:01')
    const writes = recordWrites(page)
    try {
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/coach/sessions')
      await pickClass(page, CLASS_LABEL)
      await pickSession(page, sessionId(2))
      await expect(page.getByTestId('attendance-progress')).toBeVisible()
      await page.getByRole('button', { name: 'Tất cả có mặt' }).click()
      await page.getByPlaceholder(/Nhập lý do điều chỉnh điểm danh/).fill('Quản lý điều chỉnh sau hạn chốt')
      await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
      await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
      expect(writes).toEqual([`PUT /api/sessions/${sessionId(2)}/attendances`])
      const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId(2)}/attendances`, { headers: { Authorization: `Bearer ${tk}` } })
      const items = ((await res.json()) as { items: Array<{ memberId: number; status: string | null }> }).items
      expect(Object.fromEntries(items.map((i) => [i.memberId, i.status]))).toEqual({ [AN.id]: 'PRESENT', [LINH.id]: 'PRESENT' })
      // ...and still no C07 for the Manager on the results step.
      await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
      await expect(page.getByRole('button', { name: /Gửi BTVN \/ Thông báo/ })).toHaveCount(0)
    } finally {
      setSystemSetting('training.attendance_cutoff_time', '23:59')
    }
  })

  test('Receptionist keeps the R09 attendance permission and has no C07 control', async ({ page, request }) => {
    const tk = await coachToken(request)
    const writes = recordWrites(page)
    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    await page.goto('/reception/attendance')
    await pickClass(page, CLASS_LABEL)
    await pickSession(page, sessionId(3))
    await expect(page.getByTestId('attendance-progress')).toBeVisible()
    // The header bell is the user's own notifications, in the layout's top bar, and is not part of C07. It is told apart by WHERE
    // it is (the top-bar slot of the layout), never by its name: the workspace below is everything else in the content column and
    // must contain no control at all that mentions BTVN, Thông báo or C07 (compose, send, message tab actions), whatever its name.
    const bell = page.getByRole('button', { name: 'Thông báo', exact: true })
    const contentColumn = page.locator('main > div > *')
    const topBar = contentColumn.filter({ has: bell })
    const workspace = contentColumn.filter({ hasNot: bell })
    await expect(bell).toHaveCount(1)
    await expect(bell).toBeVisible()
    await expect(topBar, 'the bell sits alone in the top-bar slot').toHaveCount(1)
    await expect(topBar.getByRole('button'), 'the top bar offers nothing but the bell').toHaveCount(1)
    await expect(workspace.getByTestId('attendance-progress'), 'the scoped area is the real workspace, not an empty one').toBeVisible()
    await expect(workspace.getByRole('button', { name: /BTVN|Thông báo|C07/ })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: /^2\. Kết quả buổi/ })).toHaveCount(0)
    await attendanceRow(page, AN.name).getByRole('button', { name: 'Có mặt' }).click()
    await attendanceRow(page, LINH.name).getByRole('button', { name: 'Đi trễ' }).click()
    await page.getByRole('button', { name: 'LƯU ĐIỂM DANH' }).click()
    await expect(page.getByText('Đã lưu điểm danh buổi học').last()).toBeVisible()
    expect(writes).toEqual([`PUT /api/sessions/${sessionId(3)}/attendances`])
    const res = await request.get(`${E2E_API_BASE_URL}/api/sessions/${sessionId(3)}/attendances`, { headers: { Authorization: `Bearer ${tk}` } })
    const items = ((await res.json()) as { items: Array<{ memberId: number; status: string | null }> }).items
    expect(Object.fromEntries(items.map((i) => [i.memberId, i.status]))).toEqual({ [AN.id]: 'PRESENT', [LINH.id]: 'LATE' })
  })

  test('Coach keeps every C07 entry point of C03 and the due date is shown as dd/mm/yyyy', async ({ page, request }) => {
    const tk = await coachToken(request)
    const posted = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/messages`, {
      headers: { Authorization: `Bearer ${tk}` },
      data: { title: 'BTVN hạn nộp của HLV', content: 'Nội dung bài tập', isHomework: true, dueDate: '2099-11-05', sendEmail: false },
    })
    expect(posted.status()).toBe(201)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/sessions')
    await pickClass(page, CLASS_LABEL)
    await pickSession(page, sessionId(1))
    await expect(page.getByTestId('attendance-progress')).toBeVisible()
    await expect(page.getByRole('button', { name: /^\+ GỬI BTVN/ })).toBeVisible()
    await page.getByRole('tab', { name: /^2\. Kết quả buổi/ }).click()
    await expect(page.getByRole('button', { name: /Gửi BTVN \/ Thông báo/ })).toBeVisible()
    await page.getByRole('tab', { name: /^3\. Tin/ }).click()
    await expect(page.getByRole('button', { name: /GỬI THÔNG BÁO/ })).toBeVisible()
    await expect(page.getByText(/Hạn nộp: 05\/11\/2099/)).toBeVisible()
    await expect(page.locator('body')).not.toContainText('2099-11-05')
    await page.getByRole('button', { name: /GỬI THÔNG BÁO/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })
})

test.describe('C05 — AI date defaults follow the Vietnam business date', () => {
  // 18:30 UTC on 06/12 is already 01:30 on 07/12 in Vietnam; Honolulu is still on 06/12 (08:30).
  test.use({ timezoneId: 'Pacific/Honolulu' })

  test('the default effective date of a new plan is the Vietnam date, not the browser or UTC date', async ({ page, request }) => {
    const tk = await coachToken(request)
    await createRecommendation(request, tk)
    const clsRes = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}`, { headers: { Authorization: `Bearer ${tk}` } })
    const cls = (await clsRes.json()) as { startDate?: string | null; endDate?: string | null }
    const clamp = (d: string) => {
      const lo = cls.startDate?.slice(0, 10)
      const hi = cls.endDate?.slice(0, 10)
      if (lo && d < lo) return lo
      if (hi && d > hi) return hi
      return d
    }
    const vnToday = '2026-12-07'
    const utcToday = '2026-12-06'
    expect(clamp(vnToday), 'precondition: the class range must separate the two dates for the test to be meaningful').not.toBe(clamp(utcToday))

    await page.clock.setFixedTime(new Date('2026-12-06T18:30:00Z'))
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
    await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).first().click()
    await expect(page.getByLabel(/Kế hoạch đích/)).toBeVisible()
    // An existing plan keeps its own dates; the defaults below apply to a brand-new plan only.
    await chooseOption(aiTargetPlanSelect(page), NEW_PLAN_OPTION)
    await expectDateValue(datePickerTrigger(page, /Hiệu lực từ ngày/), clamp(vnToday))
  })
})

// Kept as its own test, last in the serial file, so that a deviation from the UI standard is reported on its own and does not
// hide the permission tests above (a failure inside a serial describe skips every test after it).
test.describe('C06 — active tab text colour', () => {
  test('the active orange tabs use the inverse text colour of the UI standard', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/member-profile')
    await chooseOption(selectTrigger(page, 'Lớp học'), FX.className)
    await expect(page.getByRole('heading', { name: /Nguyễn Văn An/ })).toBeVisible()
    // WCAG AA / FRONTEND-UI-STANDARD: active orange controls use the dark inverse text (#080808, --color-text-inverse), never white.
    const notesTab = page.getByRole('button', { name: /^Nhận xét tiến độ \(/ })
    await expect(notesTab).toHaveCSS('color', 'rgb(8, 8, 8)')
    await page.getByRole('button', { name: /^Chỉ số cơ thể/ }).click()
    const measuresTab = page.getByRole('button', { name: /^Chỉ số cơ thể \(/ })
    await expect(measuresTab).toHaveCSS('color', 'rgb(8, 8, 8)')
  })
})
