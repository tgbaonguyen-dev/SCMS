import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'
import { displayDate } from '../../helpers/date-picker.ts'
import { vnToday } from '../../helpers/vn-date.ts'

/**
 * Real-API tests for the Coach member profile (body measurements, progress notes, PAR-Q+).
 * Requires seed-dev.sql plus e2e/fixtures/c06-note-prep.sql for the 24h-lock test.
 */

const MEMBER_ID = FX.an.id
// The seed stores An's measurements relative to the day it was loaded and the API lists the newest first, so the
// record a test creates is found by its own identity (date + weight in the row), never by its position in the list.
// The date is today in Vietnam: it cannot collide with a seeded record (those are 2 days old or older).
const MEASURED_ON = vnToday()
const OLD_NOTE = 'E2E nhan xet cu (qua 24 gio)'

function token(request: APIRequestContext, email: string): Promise<string> {
  return getApiToken(request, email)
}

const FULL_METRICS = {
  weightKg: 70.5,
  heightCm: 175,
  bodyFatPct: 18.2,
  skeletalMuscleKg: 32.4,
  visceralFatLevel: 8,
  bmrKcal: 1650,
  waistCm: 80,
  hipCm: 95,
  chestCm: 100,
  armCm: 32,
  thighCm: 55,
  restingHr: 62,
  bpSystolic: 120,
  bpDiastolic: 78,
}

/** The measurement row with this date and weight (exactly one is expected: the one the test created). */
function measurementRow(page: import('@playwright/test').Page, weightKg: number) {
  return page.getByRole('row').filter({ hasText: displayDate(MEASURED_ON) }).filter({ hasText: `${weightKg} kg` })
}

/**
 * The visually hidden native <select> "Học viên trong lớp" (kept by the app for keyboard and automation use). A plain
 * getByLabel would also match the visible roster list, whose aria-label "Danh sách học viên trong lớp" contains the same text,
 * so the control is addressed by its role: a native select is a combobox, the roster list is a listbox.
 */
function memberRosterSelect(page: Page) {
  return page.getByRole('combobox', { name: /^Học viên trong lớp/ })
}

async function openProfile(page: import('@playwright/test').Page) {
  await page.goto('/coach/member-profile')
  await chooseOption(selectTrigger(page, 'Lớp học'), FX.className)
  await expect(page.getByRole('heading', { name: /Nguyễn Văn An/ })).toBeVisible()
}


const MEMBER_A = FX.an
const MEMBER_B = FX.linh
const NOTE_PLACEHOLDER = 'Viết nhận xét tiến độ cho học viên...'

interface NoteRow {
  id: number
  memberId: number
  content: string
}

async function notesOf(request: APIRequestContext, tk: string, memberId: number): Promise<NoteRow[]> {
  const res = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes?memberId=${memberId}&pageSize=50`, {
    headers: { Authorization: `Bearer ${tk}` },
  })
  expect(res.ok()).toBeTruthy()
  return ((await res.json()) as { items: NoteRow[] }).items
}

async function purgeNotes(request: APIRequestContext, tk: string, marker: string) {
  for (const memberId of [MEMBER_A.id, MEMBER_B.id]) {
    for (const n of await notesOf(request, tk, memberId)) {
      if (n.content.includes(marker)) {
        await request.delete(`${E2E_API_BASE_URL}/api/progress-notes/${n.id}`, { headers: { Authorization: `Bearer ${tk}` } })
      }
    }
  }
}

async function openClassMember(page: import('@playwright/test').Page, memberId: number) {
  await page.goto('/coach/member-profile')
  await chooseOption(selectTrigger(page, 'Lớp học'), FX.className)
  await memberRosterSelect(page).selectOption(String(memberId))
}

test.describe('C06 coach member profile — real API', () => {

  test('editing one field keeps all 14 stored measurements (no silent data loss)', async ({
    page,
    request,
  }) => {
    const t = await token(request, SEEDED_ACCOUNTS.coach.email)
    const headers = { Authorization: `Bearer ${t}` }
    const created = await request.post(
      `${E2E_API_BASE_URL}/api/members/${MEMBER_ID}/body-measurements`,
      { headers, data: { measuredOn: MEASURED_ON, method: 'BODY_COMPOSITION', ...FULL_METRICS } },
    )
    expect(created.status()).toBe(201)
    const id = ((await created.json()) as { id: number }).id
    const pageErrors = trackPageErrors(page)

    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await openProfile(page)
      await page.getByRole('button', { name: /^Chỉ số cơ thể/ }).click()
      // The row of the record created above (70.5 kg today), not whichever record is listed first.
      await expect(measurementRow(page, 70.5)).toHaveCount(1)
      await measurementRow(page, 70.5).getByRole('button', { name: 'Sửa', exact: true }).click()

      // Every metric (not only the five visible before) is loaded into the form.
      await expect(page.getByTestId('measure-skeletalMuscleKg')).toHaveValue('32.4')
      await expect(page.getByTestId('measure-bpDiastolic')).toHaveValue('78')

      await page.getByTestId('measure-weightKg').fill('71.2')
      await page.getByRole('button', { name: 'Cập nhật lần đo' }).click()
      await expect(page.getByText('Đã cập nhật lần đo chỉ số cơ thể')).toBeVisible()
      // Before/after in the list: the same record now shows 71.2 kg and no row shows 70.5 kg any more.
      await expect(measurementRow(page, 71.2)).toHaveCount(1)
      await expect(measurementRow(page, 70.5)).toHaveCount(0)

      const list = await request.get(`${E2E_API_BASE_URL}/api/members/${MEMBER_ID}/body-measurements`, {
        headers,
      })
      const row = ((await list.json()) as Array<Record<string, unknown>>).find((m) => m.id === id)
      expect(row).toBeTruthy()
      expect(row!.weightKg).toBe(71.2)
      for (const [key, value] of Object.entries(FULL_METRICS)) {
        if (key !== 'weightKg') expect(row![key], `field ${key} must be preserved`).toBe(value)
      }
      expect(pageErrors).toEqual([])
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/body-measurements/${id}`, { headers })
    }
  })

  test('measurement form rejects out-of-range values before sending a request', async ({ page }) => {
    let writes = 0
    page.on('request', (req) => {
      if (['POST', 'PUT'].includes(req.method()) && req.url().includes('/body-measurements')) writes += 1
    })
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await openProfile(page)
    await page.getByRole('button', { name: /^Chỉ số cơ thể/ }).click()
    await page.getByTestId('measure-weightKg').fill('5')
    await page.getByTestId('measure-bpSystolic').fill('120')
    await page.getByRole('button', { name: '+ Lưu lần đo mới' }).click()
    await expect(page.getByText('Cân nặng phải từ 20 đến 300 kg.')).toBeVisible()
    await expect(page.getByText('Nhập đủ cả huyết áp tâm thu và tâm trương.')).toBeVisible()
    expect(writes).toBe(0)
  })

  test('PAR-Q+ details list all nine questions', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await openProfile(page)
    await page.getByTestId('parq-open').click()
    const details = page.getByTestId('parq-details')
    await expect(details.locator('li')).toHaveCount(9)
  })

  test('notes: author sees edit/delete within 24h, a 25h-old note is locked, delete needs confirmation', async ({
    page,
    request,
  }) => {
    const t = await token(request, SEEDED_ACCOUNTS.coach.email)
    const headers = { Authorization: `Bearer ${t}` }
    const content = `E2E nhan xet moi ${Date.now()}`
    const created = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes`, {
      headers,
      data: { memberId: MEMBER_ID, content },
    })
    expect(created.status()).toBe(201)
    const noteId = ((await created.json()) as { id: number }).id

    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await openProfile(page)

      const fresh = page.getByRole('listitem').filter({ hasText: content })
      await expect(fresh.getByRole('button', { name: 'Sửa' })).toBeVisible()
      const old = page.getByRole('listitem').filter({ hasText: OLD_NOTE })
      await expect(old, 'fixture c06-note-prep.sql is missing: the 25h-old note must exist').toHaveCount(1)
      await expect(old.getByRole('button', { name: 'Sửa' })).toHaveCount(0)
      await expect(old.getByText('Đã khóa sau 24 giờ')).toBeVisible()

      await fresh.getByRole('button', { name: 'Xóa' }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText('không thể khôi phục')
      await dialog.getByRole('button', { name: 'GIỮ LẠI' }).click()
      await expect(fresh).toBeVisible()
      await fresh.getByRole('button', { name: 'Xóa' }).click()
      await page.getByRole('button', { name: 'XÓA NHẬN XÉT' }).click()
      await expect(fresh).toHaveCount(0)
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/progress-notes/${noteId}`, { headers })
    }
  })

  test('server enforces note authorship, the 24h window and health-data access independently of the UI', async ({
    request,
  }) => {
    const minh = await token(request, SEEDED_ACCOUNTS.coach.email)
    const hoa = await token(request, 'coach.hoa@kinetra.local')
    const created = await request.post(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes`, {
      headers: { Authorization: `Bearer ${minh}` },
      data: { memberId: MEMBER_ID, content: `E2E authz ${Date.now()}` },
    })
    const noteId = ((await created.json()) as { id: number }).id
    try {
      const otherEdit = await request.put(`${E2E_API_BASE_URL}/api/progress-notes/${noteId}`, {
        headers: { Authorization: `Bearer ${hoa}` },
        data: { content: 'hijack' },
      })
      expect(otherEdit.status()).toBe(403)
      const otherDelete = await request.delete(`${E2E_API_BASE_URL}/api/progress-notes/${noteId}`, {
        headers: { Authorization: `Bearer ${hoa}` },
      })
      expect(otherDelete.status()).toBe(403)

      // The 25h-old note (fixture) cannot be edited even by its own author.
      const listed = await request.get(
        `${E2E_API_BASE_URL}/api/classes/${FX.classId}/progress-notes?memberId=${MEMBER_ID}&pageSize=50`,
        { headers: { Authorization: `Bearer ${minh}` } },
      )
      const items = ((await listed.json()) as { items: Array<{ id: number; content: string }> }).items
      const oldNote = items.find((n) => n.content === OLD_NOTE)
      if (oldNote) {
        const lateEdit = await request.put(`${E2E_API_BASE_URL}/api/progress-notes/${oldNote.id}`, {
          headers: { Authorization: `Bearer ${minh}` },
          data: { content: 'too late' },
        })
        expect(lateEdit.status()).toBe(400)
      }

      // Receptionists must not read a coach's class member profile (health data).
      const rec = await token(request, SEEDED_ACCOUNTS.receptionist.email)
      const profile = await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/members/${MEMBER_ID}`, {
        headers: { Authorization: `Bearer ${rec}` },
      })
      expect(profile.status()).toBe(403)
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/progress-notes/${noteId}`, {
        headers: { Authorization: `Bearer ${minh}` },
      })
    }
  })

  // H2. Real API with two distinct members; the stored memberId/content is the evidence.
  test('a note drafted for member A is never submitted for member B after switching the member', async ({
    page,
    request,
  }) => {
    const tk = await token(request, SEEDED_ACCOUNTS.coach.email)
    const marker = `E2E ctx ${Date.now()}`
    const draftForA = `${marker} soạn cho An`
    const noteForB = `${marker} nhận xét của Linh`
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await openClassMember(page, MEMBER_A.id)
      await expect(page.getByRole('heading', { name: new RegExp(MEMBER_A.name) })).toBeVisible()
      const box = page.getByPlaceholder(NOTE_PLACEHOLDER)
      await box.fill(draftForA)

      await memberRosterSelect(page).selectOption(String(MEMBER_B.id))
      await expect(page.getByRole('heading', { name: new RegExp(MEMBER_B.name) })).toBeVisible()
      // The draft belongs to member A: it must not follow the selection.
      await expect(box).toHaveValue('')
      const add = page.getByRole('button', { name: 'Thêm nhận xét tiến độ' })
      if (await add.isEnabled()) await add.click() // only possible when the draft leaked (the old behaviour)
      expect((await notesOf(request, tk, MEMBER_B.id)).some((n) => n.content.includes(draftForA))).toBe(false)

      await box.fill(noteForB)
      await add.click()
      await expect(page.getByText('Đã lưu nhận xét tiến độ')).toBeVisible()
      const bNotes = await notesOf(request, tk, MEMBER_B.id)
      expect(bNotes.filter((n) => n.content === noteForB).map((n) => n.memberId)).toEqual([MEMBER_B.id])

      // Back on member A the draft is restored in its own context, and only then stored for A.
      await memberRosterSelect(page).selectOption(String(MEMBER_A.id))
      await expect(box).toHaveValue(draftForA)
      await add.click()
      await expect(page.getByRole('listitem').filter({ hasText: draftForA })).toBeVisible()
      const aNotes = await notesOf(request, tk, MEMBER_A.id)
      expect(aNotes.filter((n) => n.content === draftForA).map((n) => n.memberId)).toEqual([MEMBER_A.id])
      expect((await notesOf(request, tk, MEMBER_B.id)).filter((n) => n.content === draftForA)).toHaveLength(0)
    } finally {
      await purgeNotes(request, tk, marker)
    }
  })

  // INTERCEPTED (delay only; the backend is real): the answer for A arrives after the coach moved to B.
  test('a slow save for member A cannot touch member B’s screen and is stored for A (intercepted delay)', async ({
    page,
    request,
  }) => {
    const tk = await token(request, SEEDED_ACCOUNTS.coach.email)
    const marker = `E2E late ${Date.now()}`
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.route(`**/api/classes/${FX.classId}/progress-notes`, async (route) => {
        if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 1500))
        await route.continue()
      })
      await openClassMember(page, MEMBER_A.id)
      await expect(page.getByRole('heading', { name: new RegExp(MEMBER_A.name) })).toBeVisible()
      await page.getByPlaceholder(NOTE_PLACEHOLDER).fill(`${marker} cho An`)
      await page.getByRole('button', { name: 'Thêm nhận xét tiến độ' }).click()
      await memberRosterSelect(page).selectOption(String(MEMBER_B.id))
      await expect(page.getByRole('heading', { name: new RegExp(MEMBER_B.name) })).toBeVisible()
      await expect.poll(async () => (await notesOf(request, tk, MEMBER_A.id)).some((n) => n.content === `${marker} cho An`)).toBe(true)
      // B's list never shows A's note and B stores nothing.
      await expect(page.getByRole('listitem').filter({ hasText: marker })).toHaveCount(0)
      expect((await notesOf(request, tk, MEMBER_B.id)).filter((n) => n.content.includes(marker))).toHaveLength(0)
    } finally {
      await purgeNotes(request, tk, marker)
    }
  })

  test('measurement drafts and edit mode stay inside their member; switching resets the form', async ({
    page,
    request,
  }) => {
    const tk = await token(request, SEEDED_ACCOUNTS.coach.email)
    const created = await request.post(`${E2E_API_BASE_URL}/api/members/${MEMBER_A.id}/body-measurements`, {
      headers: { Authorization: `Bearer ${tk}` },
      data: { measuredOn: MEASURED_ON, method: 'SCALE', weightKg: 66.6 },
    })
    expect(created.status()).toBe(201)
    const measurementId = ((await created.json()) as { id: number }).id
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await openClassMember(page, MEMBER_A.id)
      await page.getByRole('button', { name: /^Chỉ số cơ thể/ }).click()
      await expect(measurementRow(page, 66.6)).toHaveCount(1)
      await measurementRow(page, 66.6).getByRole('button', { name: 'Sửa', exact: true }).click()
      await expect(page.getByTestId('measure-weightKg')).toHaveValue('66.6')

      await memberRosterSelect(page).selectOption(String(MEMBER_B.id))
      await expect(page.getByRole('heading', { name: new RegExp(MEMBER_B.name) })).toBeVisible()
      // No edit mode, no weight carried over; the previous member's rows are gone.
      await expect(page.getByTestId('measure-weightKg')).toHaveValue('')
      await expect(page.getByRole('button', { name: 'Cập nhật lần đo' })).toHaveCount(0)
      await page.getByTestId('measure-weightKg').fill('55')
      await page.getByRole('button', { name: '+ Lưu lần đo mới' }).click()
      await expect(page.getByText('Đã thêm lần đo chỉ số cơ thể mới')).toBeVisible()
      const listB = await request.get(`${E2E_API_BASE_URL}/api/members/${MEMBER_B.id}/body-measurements`, { headers: { Authorization: `Bearer ${tk}` } })
      const rowsB = (await listB.json()) as Array<{ id: number; memberId: number; weightKg: number }>
      expect(rowsB.filter((m) => m.weightKg === 55).every((m) => m.memberId === MEMBER_B.id)).toBe(true)
      // Member A's record is untouched.
      const listA = await request.get(`${E2E_API_BASE_URL}/api/members/${MEMBER_A.id}/body-measurements`, { headers: { Authorization: `Bearer ${tk}` } })
      expect(((await listA.json()) as Array<{ id: number; weightKg: number }>).find((m) => m.id === measurementId)?.weightKg).toBe(66.6)
      for (const m of rowsB.filter((x) => x.weightKg === 55)) {
        await request.delete(`${E2E_API_BASE_URL}/api/body-measurements/${m.id}`, { headers: { Authorization: `Bearer ${tk}` } })
      }
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/body-measurements/${measurementId}`, { headers: { Authorization: `Bearer ${tk}` } })
    }
  })

  // INTERCEPTED failure.
  test('a failed profile load shows an error with retry and never keeps the previous member’s data (intercepted failure)', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await openClassMember(page, MEMBER_A.id)
    await expect(page.getByRole('heading', { name: new RegExp(MEMBER_A.name) })).toBeVisible()
    let fail = true
    await page.route(`**/api/classes/${FX.classId}/members/${MEMBER_B.id}`, (route) =>
      fail ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Không đọc được hồ sơ.' } }) : route.continue(),
    )
    await memberRosterSelect(page).selectOption(String(MEMBER_B.id))
    const alert = page.getByRole('alert').filter({ hasText: 'Không đọc được hồ sơ.' })
    await expect(alert).toBeVisible()
    await expect(page.getByRole('heading', { name: new RegExp(MEMBER_A.name) })).toHaveCount(0)
    fail = false
    await alert.getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByRole('heading', { name: new RegExp(MEMBER_B.name) })).toBeVisible()
  })
})

test('roster search clears a hidden recipient until the coach explicitly selects another member', async ({ page }) => {
  await loginCached(page, SEEDED_ACCOUNTS.coach)
  await openProfile(page)
  const send = page.getByRole('button', { name: /^Gửi tin \/ BTVN riêng/i })
  await expect(send).toContainText(MEMBER_A.name)
  const search = page.getByRole('textbox', { name: 'Tìm học viên theo tên hoặc mã học viên' })
  await search.fill('Pham Thuy Linh')
  await expect(send).toHaveCount(0)
  await expect(memberRosterSelect(page)).toHaveValue('')
  const roster = page.getByRole('listbox', { name: 'Danh sách học viên trong lớp' })
  await expect(roster.getByRole('option')).toHaveCount(1)
  await roster.getByRole('option', { name: new RegExp(MEMBER_B.name) }).click()
  await expect(send).toContainText(MEMBER_B.name)
  await search.fill('ZZZZZZ')
  await expect(send).toHaveCount(0)
})
