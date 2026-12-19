import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { setSystemSetting } from '../../helpers/integration/db.ts'
import { resetSessions } from '../../helpers/integration/session-state.ts'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX, sessionId } from '../../helpers/integration/fixtures.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'
import { pickClass, pickSession } from '../../helpers/integration/coach-ui.ts'

/**
 * FR-4.11 (PR #85 review): the Manager is read-only on the Coach screens C05, C06 and the C07 entry points of C03, while
 * the Manager keeps the attendance/result override on the shared session workspace.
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
      // The row still offers a read-only detail dialog with every recorded metric.
      await page.getByRole('button', { name: /^Chi tiết lần đo/ }).first().click()
      const detail = page.getByRole('dialog', { name: 'Chi tiết lần đo chỉ số' })
      await expect(detail).toContainText('70.5 kg')
      await detail.getByRole('button', { name: 'Đóng', exact: true }).click()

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
    await expect(page.getByRole('button', { name: /Gửi BTVN \/ Thông báo/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /GỬI THÔNG BÁO/ })).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // Read-only list of messages, with the due date in Vietnamese format.
    await expect(page.getByText('BTVN kiểm tra hạn nộp')).toBeVisible()
    await expect(page.getByText(/Hạn hoàn thành: 31\/12\/2099/)).toBeVisible()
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
      await expect(page.getByRole('button', { name: /Gửi BTVN \/ Thông báo/ })).toHaveCount(0)
    } finally {
      setSystemSetting('training.attendance_cutoff_time', '23:59')
    }
  })

  test('Receptionist cannot use the retired route or read or write class attendance', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const headers = { Authorization: `Bearer ${token}` }
    const endpoint = `${E2E_API_BASE_URL}/api/sessions/${sessionId(1)}/attendances`
    expect((await request.get(endpoint, { headers })).status()).toBe(403)
    expect((await request.put(endpoint, { headers, data: { items: [] } })).status()).toBe(403)
    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    await page.goto('/reception/attendance', { waitUntil: 'networkidle' })
    await expect(page.getByTestId('attendance-progress')).toHaveCount(0)
    await expect(page.getByTestId('session-lock-reason')).toHaveCount(0)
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
    await expect(page.getByRole('button', { name: /Gửi BTVN \/ Thông báo/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /GỬI THÔNG BÁO/ })).toBeVisible()
    await expect(page.getByText(/Hạn hoàn thành: 05\/11\/2099/)).toBeVisible()
    await expect(page.locator('body')).not.toContainText('2099-11-05')
    await page.getByRole('button', { name: /GỬI THÔNG BÁO/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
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
