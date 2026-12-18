import { chooseOption, expectSelectedText, listOptionNames } from '../helpers/base-ui-select.ts'
import { pickDate } from '../helpers/date-picker.ts'
/**
 * Class creation, class management, center schedule and desk enrollment.
 *
 * Two groups:
 *  - "reads and intercepted responses": never writes, runs against any local stack. Tests whose title
 *    contains "[intercepted]" change or delay a response in the browser to reach a state on purpose.
 *  - "writes on an owned stack": creates classes, members, enrollments and payments against the real
 *    backend. It runs only on the disposable database of the isolated runner:
 *      node e2e/runner.mjs --shared-only class-scheduling.spec.ts
 */
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../helpers/auth.ts'
import { execOwnedSql } from '../helpers/integration/db.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'


/** Seeded catalog ids of docs/db/seed-dev.sql. */
const YOGA = { courseId: 4, roomId: 2 }
const GYM = { courseId: 6, roomId: 5 }
const COACH_MINH = 3
const COACH_HOA = 10

interface Session { id: number; startsAt: string; endsAt: string; roomId: number; coachId: number; status: string; isSubstitute: boolean }
interface ClassRecord {
  id: number
  name: string
  status: string
  maxStudents: number
  enrolledCount: number
  coachId: number
  sessions: Session[]
  roster: { memberId: number }[]
}

const RUN = Date.now().toString(36)

const vnDate = (instant: number | string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(instant))
const daysFromToday = (days: number) => vnDate(Date.now() + days * 86_400_000)
const displayDate = (iso: string) => iso.split('-').reverse().join('/')

const field = (scope: Page | Locator, label: string) =>
  scope.getByLabel(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\*?$`))

async function api<T>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  data?: unknown,
  email: string = SEEDED_ACCOUNTS.manager.email,
): Promise<T> {
  const token = await getApiToken(request, email)
  const response = await request.fetch(`${E2E_API_BASE_URL}${path}`, {
    method, data, headers: { Authorization: `Bearer ${token}` },
  })
  expect(response.ok(), `${method} ${path} returned ${response.status()}: ${await response.text()}`).toBeTruthy()
  return (await response.json()) as T
}

const getClass = (request: APIRequestContext, id: number) => api<ClassRecord>(request, 'GET', `/api/classes/${id}`)

async function createClass(
  request: APIRequestContext,
  input: Partial<Record<string, unknown>> & { name: string; startTime: string; endTime: string },
  open = true,
): Promise<ClassRecord> {
  const created = await api<ClassRecord>(request, 'POST', '/api/classes', {
    ...YOGA, coachId: COACH_HOA, startDate: daysFromToday(21), daysOfWeek: [1], maxStudents: 12, price: 500_000, ...input,
  })
  return open ? api<ClassRecord>(request, 'POST', `/api/classes/${created.id}/open`) : created
}

function countRequests(page: Page, method: string, pathname: RegExp) {
  const seen: string[] = []
  page.on('request', (request) => {
    if (request.method() === method && pathname.test(new URL(request.url()).pathname)) seen.push(request.url())
  })
  return seen
}

async function fillClassForm(page: Page, input: { name: string; size: string; startTime: string; endTime: string; weekday: string }) {
  const form = page.getByRole('form', { name: 'Thông tin lớp học' })
  await chooseOption(field(form, 'Khóa học'), 'Yoga Căn Bản')
  await field(form, 'Tên lớp').fill(input.name)
  await chooseOption(field(form, 'Huấn luyện viên phụ trách'), 'Nguyễn Thị Hoa')
  await field(form, 'Sĩ số tối đa').fill(input.size)
  await chooseOption(field(form, 'Phòng tập'), /Studio Yoga A1/)
  await expect(form.getByTestId('class-price')).toHaveValue('')
  await form.getByTestId('class-price').fill('500000')
  await form.getByRole('button', { name: input.weekday }).click()
  await pickDate(field(form, 'Ngày khai giảng'), daysFromToday(21))
  await field(form, 'Giờ bắt đầu').fill(input.startTime)
  await field(form, 'Giờ kết thúc').fill(input.endTime)
  return form
}

/** Opens the week that contains the session and returns the card of that class. */
async function showWeek(page: Page, session: Session, className: string) {
  await page.getByLabel('Đi tới ngày').fill(displayDate(vnDate(session.startsAt)))
  await page.getByRole('button', { name: 'Đi tới' }).click()
  const card = page.getByTestId('session-' + session.id).filter({ visible: true })
  await expect(card).toHaveAccessibleName(new RegExp(className))
  await expect(card).toBeVisible()
  return card
}

test.beforeEach(async ({ request }) => {
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
})

test.describe('class scheduling: reads and intercepted responses', () => {
  test('eligible rooms follow the course and class size, and a room that no longer fits is cleared', async ({ page }) => {
    const errors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes/new')
    const form = page.getByRole('form', { name: 'Thông tin lớp học' })
    await chooseOption(field(form, 'Khóa học'), 'Yoga Căn Bản')
    await field(form, 'Sĩ số tối đa').fill('12')
    const room = field(form, 'Phòng tập')
    await expect(room).toBeEnabled()
    const options = await listOptionNames(room)
    expect(options.some(name => name.includes('Studio Yoga A1'))).toBe(true)
    expect(options.some(name => name.includes('Hồ bơi'))).toBe(false)
    await chooseOption(room, /Studio Yoga A1/)
    await field(form, 'Sĩ số tối đa').fill('25')
    await expect(page.getByText('Không có phòng hoạt động phù hợp môn và đủ sức chứa.')).toBeVisible()
    await expectSelectedText(room, 'Chọn phòng')
    // Going back to a size that fits does not silently restore the dropped room.
    await field(form, 'Sĩ số tối đa').fill('12')
    await expect(room).toBeEnabled()
    await expectSelectedText(room, 'Chọn phòng')
    await expect(page.getByRole('button', { name: 'Tạo lớp', exact: true })).toBeDisabled()
    expect(errors).toEqual([])
  })

  test('quick weekday and duration presets fill the schedule cleanly', async ({ page }) => {
    const errors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes/new')
    const form = page.getByRole('form', { name: 'Thông tin lớp học' })
    await form.getByRole('button', { name: '2-4-6' }).click()
    await expect(form.getByRole('button', { name: 'Thứ 2' })).toHaveAttribute('aria-pressed', 'true')
    await expect(form.getByRole('button', { name: 'Thứ 4' })).toHaveAttribute('aria-pressed', 'true')
    await expect(form.getByRole('button', { name: 'Thứ 6' })).toHaveAttribute('aria-pressed', 'true')
    await field(form, 'Giờ bắt đầu').fill('08:00')
    await form.getByRole('button', { name: '120p' }).click()
    await expect(field(form, 'Giờ kết thúc')).toHaveValue('10:00')
    expect(errors).toEqual([])
  })

  test('[intercepted] a preview answer that arrives after the inputs changed is discarded', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes/new')
    const form = await fillClassForm(page, { name: 'Xem trước', size: '12', startTime: '06:00', endTime: '07:00', weekday: 'Thứ 2' })
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    await page.route('**/api/classes/preview-schedule', async (route) => {
      await held
      await route.continue().catch(() => undefined)
    })
    const sent = page.waitForRequest('**/api/classes/preview-schedule')
    await form.getByRole('button', { name: 'Xem trước lịch' }).click()
    await sent
    await field(form, 'Giờ bắt đầu').fill('06:15')
    release()
    await expect(page.getByText('Chưa có bản xem trước cho thông tin hiện tại')).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('list', { name: 'Danh sách buổi dự kiến' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tạo lớp', exact: true })).toBeDisabled()
  })

  test('[intercepted] a slow session never fills the panel opened for another session; keyboard works', async ({ page, request }) => {
    const sessions = await api<(Session & { classId: number; className: string })[]>(
      request, 'GET', `/api/sessions?fromDate=${daysFromToday(1)}&toDate=${daysFromToday(30)}`)
    const first = sessions[0]
    const other = sessions.find((item) => item.classId !== first.classId
      && vnDate(item.startsAt) >= vnDate(first.startsAt))!
    expect(other, 'the seed must have upcoming sessions of two classes').toBeTruthy()

    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/schedule')
    let release!: () => void
    const held = new Promise<void>((resolve) => { release = resolve })
    await page.route(`**/api/classes/${first.classId}`, async (route) => {
      await held
      await route.continue().catch(() => undefined)
    })

    const open = async (session: typeof first) => {
      await page.getByLabel('Đi tới ngày').fill(displayDate(vnDate(session.startsAt)))
      await page.getByRole('button', { name: 'Đi tới' }).click()
      const card = page.getByTestId('session-' + session.id).filter({ visible: true })
      await card.focus()
      await page.keyboard.press('Enter')
      return card
    }

    const loading = page.getByRole('dialog', { name: 'Buổi học', exact: true })
    const card = await open(first)
    await expect(loading).toBeVisible()
    await expect(loading.getByRole('heading')).toBeFocused()
    await expect(loading.getByRole('form')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(loading).toHaveCount(0)
    await expect(card).toBeFocused()

    await open(other)
    const panel = page.getByRole('dialog', { name: new RegExp(`${other.className} · Buổi`) })
    await expect(panel.getByRole('form', { name: 'Dời buổi học' })).toBeVisible()
    release()
    await page.waitForLoadState('networkidle')
    await expect(panel).toBeVisible()
    await expect(page.getByRole('dialog', { name: new RegExp(`${first.className} · Buổi`) })).toHaveCount(0)
    // No native modal dialog: toasts are never hidden behind a top layer.
    await expect(page.locator('dialog')).toHaveCount(0)
  })

  test('training of a class opens the Coach screens read-only for that class', async ({ page }) => {
    const errors = trackPageErrors(page)
    const writes = countRequests(page, 'POST', /training-plans|progress-notes|messages/)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes/4')
    await page.getByRole('button', { name: 'Đào tạo', exact: true }).last().click()
    const training = page.getByRole('region', { name: 'Đào tạo của lớp' })
    await training.getByRole('button', { name: 'Xem kế hoạch tập' }).click()
    await expect(page).toHaveURL(/\/coach\/plans\?classId=4$/)
    await expectSelectedText(page.getByRole('combobox', { name: 'Lọc kế hoạch theo lớp' }), 'Yoga Căn Bản K01')
    await expect(page.getByRole('button', { name: /Tạo kế hoạch/i })).toHaveCount(0)

    await page.goto('/manager/classes/4')
    await page.getByRole('button', { name: /^Học viên \(/ }).click()
    await page.getByRole('button', { name: /^Hồ sơ tập luyện của / }).first().click()
    await expect(page).toHaveURL(/\/coach\/member-profile\?classId=4&memberId=\d+$/)
    await expectSelectedText(page.getByRole('combobox').first(), 'Yoga Căn Bản K01')
    await page.waitForLoadState('networkidle')
    expect(writes).toEqual([])
    expect(errors).toEqual([])
  })

  test('[intercepted] training links follow the permissions of their screens', async ({ page }) => {
    let removed = ['plan.manage']
    await page.route('**/api/auth/me', async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as { permissions?: string[] }
      await route.fulfill({ response, json: { ...body, permissions: (body.permissions ?? []).filter((code) => !removed.includes(code)) } })
    })
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes/4')
    await page.getByRole('button', { name: 'Đào tạo', exact: true }).last().click()
    const training = page.getByRole('region', { name: 'Đào tạo của lớp' })
    await expect(training.getByRole('button', { name: 'Xem buổi học và tin nhắn' })).toBeVisible()
    await expect(training.getByRole('button', { name: 'Xem kế hoạch tập' })).toHaveCount(0)
    await page.goto('/coach/plans?classId=4')
    await expect(page.getByTestId('error-status-403')).toBeVisible()

    removed = ['plan.manage', 'attendance.own', 'progress.note', 'health.view', 'health.record', 'injury.view', 'message.send']
    await page.goto('/manager/classes/4')
    await expect(page.getByRole('button', { name: /^Buổi học \(/ })).toBeVisible()
    // Only the sidebar group of the same name remains.
    await expect(page.getByRole('group', { name: 'Nội dung lớp' }).getByRole('button', { name: 'Đào tạo' })).toHaveCount(0)
  })

  test('[intercepted] removing schedule.view_all hides the center schedule and blocks its address', async ({ page }) => {
    await page.route('**/api/auth/me', async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as { permissions?: string[] }
      await route.fulfill({ response, json: { ...body, permissions: (body.permissions ?? []).filter((code) => code !== 'schedule.view_all') } })
    })
    const calls = countRequests(page, 'GET', /^\/api\/sessions$/)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes')
    await expect(page.getByRole('heading', { name: 'Quản lý lớp học' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Lịch trung tâm' })).toHaveCount(0)
    await page.goto('/manager/schedule')
    await expect(page.getByTestId('error-status-403')).toBeVisible()
    expect(calls).toEqual([])
  })

  test('a receptionist cannot open the manager class screens', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    for (const path of ['/manager/classes', '/manager/classes/new', '/manager/classes/1', '/manager/schedule']) {
      await page.goto(path)
      await expect(page.getByTestId('error-status-403'), path).toBeVisible()
    }
  })

  test('the four screens fit 390, 768, 1280 and 1440 pixels without sideways scrolling', async ({ page }) => {
    const errors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    for (const width of [390, 768, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      for (const path of ['/manager/classes', '/manager/classes/new', '/manager/classes/1', '/manager/schedule']) {
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `${path} at ${width}`).toBeLessThanOrEqual(0)
      }
    }
    expect(errors).toEqual([])
  })
})

test.describe('class scheduling: writes on an owned stack', () => {
  // Writes data: skipped outside the runner; inside it, ownership of the database is verified before the first test.
  installWriteGuard({ whenNotOwned: 'skip' })
  test.describe.configure({ mode: 'serial' })

  const mainName = `E2E Yoga ${RUN}`
  let mainId = 0

  test('create a draft from a conflict-free preview, then open it without reloading', async ({ page }) => {
    const errors = trackPageErrors(page)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes')
    await page.getByRole('button', { name: 'Tạo lớp mới' }).click()
    const form = await fillClassForm(page, { name: mainName, size: '12', startTime: '06:00', endTime: '07:00', weekday: 'Thứ 2' })
    const create = form.getByRole('button', { name: 'Tạo lớp', exact: true })
    const previewResponse = page.waitForResponse('**/api/classes/preview-schedule')
    await form.getByRole('button', { name: 'Xem trước lịch' }).click()
    await expect(page.getByText('Không có xung đột')).toBeVisible()
    const preview = await (await previewResponse).json() as { sessions: { seqNo: number }[] }
    expect(preview.sessions).toHaveLength(12)
    await expect(page.getByRole('list', { name: 'Danh sách buổi dự kiến' }).getByRole('listitem')).toHaveCount(10)

    await field(form, 'Giờ kết thúc').fill('07:15')
    await expect(page.getByText('Chưa có bản xem trước cho thông tin hiện tại')).toBeVisible()
    await expect(create).toBeDisabled()
    await form.getByRole('button', { name: 'Xem trước lịch' }).click()
    await expect(create).toBeEnabled()

    const posts = countRequests(page, 'POST', /^\/api\/classes$/)
    await create.dblclick()
    await expect(page).toHaveURL(/\/manager\/classes\/\d+$/)
    expect(posts).toHaveLength(1)
    mainId = Number(page.url().split('/').pop())
    const info = page.getByRole('region', { name: 'Thông tin lớp' })
    await expect(info.getByText('Nháp', { exact: true })).toBeVisible()

    await page.evaluate(() => { (window as { __sameDocument?: boolean }).__sameDocument = true })
    const opener = info.getByRole('button', { name: 'Mở đăng ký' })
    await opener.click()
    // The shared confirmation keeps the keyboard inside and gives focus back.
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Quay lại' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(opener).toBeFocused()
    // A refusal naming a room closure shows its Vietnamese type, not the stored code.
    await page.route(/\/api\/classes\/\d+\/open$/, (route) => route.fulfill({
      status: 409,
      json: { code: 'CONFLICT', message: 'Không thể mở lớp do xung đột lịch: Buổi #1: Trùng lịch chặn phòng (MAINTENANCE)..' },
    }), { times: 1 })
    await opener.click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mở đăng ký' }).click()
    await expect(page.getByText('Trùng lịch khóa phòng (Bảo trì)')).toBeVisible()
    await opener.click()
    await page.getByRole('dialog').getByRole('button', { name: 'Mở đăng ký' }).click()
    await expect(info.getByRole('button', { name: 'Tăng sức chứa' })).toBeVisible()
    expect(await page.evaluate(() => (window as { __sameDocument?: boolean }).__sameDocument)).toBe(true)
    expect(errors).toEqual([])
  })

  test('a conflict that appears after a clean preview is shown and nothing is created', async ({ page, request }) => {
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/classes/new')
    const name = `E2E Trùng ${RUN}`
    const form = await fillClassForm(page, { name, size: '12', startTime: '06:00', endTime: '07:00', weekday: 'Thứ 3' })
    await form.getByRole('button', { name: 'Xem trước lịch' }).click()
    await expect(page.getByText('Không có xung đột')).toBeVisible()
    const conflict = await createClass(request, { name: `E2E Chen trước ${RUN}`, daysOfWeek: [2], startTime: '06:00', endTime: '07:00' })

    try {
      const posts = countRequests(page, 'POST', /^\/api\/classes$/)
      await form.getByRole('button', { name: 'Tạo lớp', exact: true }).click()
      await expect(page.getByText('Lịch vừa phát sinh xung đột')).toBeVisible()
      await expect(page.getByText(/buổi bị xung đột/)).toBeVisible()
      await expect(page.getByText(`Trùng phòng & HLV — ${conflict.name}`, { exact: false }).first()).toBeVisible()
      await expect(form.getByRole('button', { name: 'Tạo lớp', exact: true })).toBeDisabled()
      expect(posts).toEqual([])
      const found = await api<{ totalCount: number }>(request, 'GET', `/api/classes?search=${encodeURIComponent(name)}`)
      expect(found.totalCount).toBe(0)
    } finally {
      await api<ClassRecord>(request, 'POST', `/api/classes/${conflict.id}/cancel`, {
        reason: 'Kết thúc kiểm tra xung đột lịch', isEmergency: false,
      })
    }
  })

  test('raise capacity and replace the coach; an outdated form is not saved', async ({ page, request }) => {
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto(`/manager/classes/${mainId}`)
    const info = page.getByRole('region', { name: 'Thông tin lớp' })
    const resize = page.getByRole('dialog', { name: 'Tăng sức chứa' })
    const replace = page.getByRole('dialog', { name: 'Đổi Huấn luyện viên' })
    const puts = countRequests(page, 'PUT', /^\/api\/classes\/\d+$/)

    await info.getByRole('button', { name: 'Tăng sức chứa' }).click()
    await field(resize, 'Sĩ số tối đa').fill('10')
    await resize.getByRole('button', { name: 'Lưu' }).click()
    await expect(resize.getByText('Nhập sĩ số lớn hơn 12.')).toBeVisible()
    await field(resize, 'Sĩ số tối đa').fill('21')
    await resize.getByRole('button', { name: 'Lưu' }).click()
    await expect(resize.getByText('Sĩ số vượt sức chứa phòng (tối đa 20 người).')).toBeVisible()

    // Someone else raises the size while this form is open.
    await api(request, 'PUT', `/api/classes/${mainId}`, { maxStudents: 13 })
    await field(resize, 'Sĩ số tối đa').fill('14')
    await resize.getByRole('button', { name: 'Lưu' }).click()
    await expect(page.getByText('Dữ liệu vừa được thay đổi ở nơi khác')).toBeVisible()
    expect(puts).toEqual([])
    await page.keyboard.press('Escape')
    await expect(info.getByText('13 học viên')).toBeVisible()

    await info.getByRole('button', { name: 'Tăng sức chứa' }).click()
    await field(resize, 'Sĩ số tối đa').fill('14')
    await resize.getByRole('button', { name: 'Lưu' }).click()
    await expect(page.getByText('Đã tăng sức chứa lớp')).toBeVisible()
    await expect(info.getByText('14 học viên')).toBeVisible()

    await info.getByRole('button', { name: 'Đổi HLV' }).click()
    await chooseOption(field(replace, 'Huấn luyện viên mới'), /Trần Quang Minh/)
    await field(replace, 'Lý do').fill('Huấn luyện viên đổi lịch công tác')
    const changeCoach = replace.getByRole('button', { name: 'Đổi HLV' })
    page.once('dialog', dialog => dialog.dismiss())
    await changeCoach.click()
    expect((await getClass(request, mainId)).coachId).not.toBe(COACH_MINH)
    page.once('dialog', dialog => dialog.accept())
    await changeCoach.click()
    await expect(page.getByText('Đã đổi Huấn luyện viên')).toBeVisible()
    await expect(info.getByText('Trần Quang Minh')).toBeVisible()
    expect((await getClass(request, mainId)).coachId).toBe(COACH_MINH)
  })

  test('reschedule, substitute and cancel single sessions with conflict and outdated-data handling', async ({ page, request }) => {
    test.setTimeout(90_000)
    const sessions = (await getClass(request, mainId)).sessions
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/schedule')
    const dialog = page.getByRole('dialog', { name: new RegExp(`${mainName} · Buổi`) })

    let card = await showWeek(page, sessions[0], mainName)
    await card.click()
    const move = dialog.getByRole('form', { name: 'Dời buổi học' })
    await expectSelectedText(field(move, 'Phòng'), /Studio Yoga A1/)
    await field(move, 'Giờ bắt đầu').fill('06:30')
    await field(move, 'Giờ kết thúc').fill('07:30')
    await chooseOption(field(move, 'Phòng'), /Studio Yoga A1/)
    await move.getByRole('button', { name: 'Dời buổi' }).click()
    await expect(page.getByText('Đã dời buổi học')).toBeVisible()
    await expect(card).toHaveAccessibleName(/06:30\s*–\s*07:30/)

    await card.click()
    await dialog.getByRole('button', { name: 'Dạy thay' }).click()
    const substitute = dialog.getByRole('form', { name: 'Gán dạy thay' })
    await chooseOption(field(substitute, 'Huấn luyện viên dạy thay'), /Nguyễn Thị Hoa/)
    await field(substitute, 'Lý do').fill('Huấn luyện viên chính nghỉ đột xuất')
    await substitute.getByRole('button', { name: 'Gán dạy thay' }).click()
    await expect(page.getByText('Đã gán Huấn luyện viên dạy thay')).toBeVisible()
    await expect(card).toContainText('Dạy thay')

    // Moving the second session onto the third one is refused by the server.
    card = await showWeek(page, sessions[1], mainName)
    await card.click()
    await pickDate(field(move, 'Ngày mới'), vnDate(sessions[2].startsAt))
    await chooseOption(field(move, 'Phòng'), /Studio Yoga A1/)
    const rejectedMove = page.waitForResponse(response =>
      new URL(response.url()).pathname === `/api/sessions/${sessions[1].id}/reschedule`)
    await move.getByRole('button', { name: 'Dời buổi' }).click()
    expect((await rejectedMove).status()).toBe(409)
    await expect(page.getByText(/trùng lịch|bị trùng/i).first()).toBeVisible()
    await page.keyboard.press('Escape')

    // Someone else moves the session while this form is open.
    await card.click()
    await field(move, 'Giờ bắt đầu').fill('07:00')
    await field(move, 'Giờ kết thúc').fill('08:00')
    const day = vnDate(sessions[1].startsAt)
    await api(request, 'PUT', `/api/sessions/${sessions[1].id}/reschedule`, {
      newStartsAt: `${day}T13:00:00+07:00`, newEndsAt: `${day}T14:00:00+07:00`, newRoomId: YOGA.roomId, isEmergency: false,
    })
    const writes = countRequests(page, 'PUT', /\/reschedule$/)
    await chooseOption(field(move, 'Phòng'), /Studio Yoga A1/)
    await move.getByRole('button', { name: 'Dời buổi' }).click()
    await expect(page.getByText('Dữ liệu vừa được thay đổi ở nơi khác')).toBeVisible()
    expect(writes).toEqual([])
    await page.keyboard.press('Escape')
    await expect(card).toHaveAccessibleName(/13:00\s*–\s*14:00/)

    await card.click()
    await dialog.getByRole('button', { name: 'Hủy buổi' }).click()
    const cancel = dialog.getByRole('form', { name: 'Hủy buổi học' })
    await cancel.getByRole('button', { name: 'Xác nhận hủy buổi' }).click()
    await expect(cancel.getByRole('alert').first()).toBeVisible()
    await field(cancel, 'Lý do hủy').fill('Trung tâm bảo trì điện')
    await cancel.getByRole('button', { name: 'Xác nhận hủy buổi' }).click()
    await expect(page.getByText('Đã hủy buổi học')).toBeVisible()
    await expect(card).toContainText('Đã hủy')
    await card.click()
    await expect(dialog.getByText('không thể thay đổi')).toBeVisible()
    await expect(dialog.getByRole('form')).toHaveCount(0)
    expect((await getClass(request, mainId)).sessions[1].status).toBe('CANCELLED')
  })

  test('cancelling a class needs a reason and a confirmation; a draft can be deleted', async ({ page, request }) => {
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto(`/manager/classes/${mainId}`)
    const info = page.getByRole('region', { name: 'Thông tin lớp' })
    const panel = page.getByRole('dialog', { name: /^Hủy lớp / })
    const cancels = countRequests(page, 'POST', /^\/api\/classes\/\d+\/cancel$/)
    await info.getByRole('button', { name: 'Hủy lớp' }).click()
    await panel.getByRole('button', { name: 'Hủy lớp' }).click()
    await expect(panel.getByText('Xác nhận hủy toàn bộ lớp trước khi tiếp tục.')).toBeVisible()
    expect(cancels).toEqual([])
    await field(panel, 'Lý do hủy').fill('Không đủ sĩ số tối thiểu')
    await panel.getByRole('checkbox', { name: 'Tôi xác nhận hủy toàn bộ lớp này' }).check()
    await panel.getByRole('button', { name: 'Hủy lớp' }).click()
    await expect(page.getByText('Đã hủy lớp')).toBeVisible()
    await expect(info.getByRole('button')).toHaveCount(0)
    expect((await getClass(request, mainId)).status).toBe('CANCELLED')

    const draft = await createClass(request, { name: `E2E Nháp ${RUN}`, daysOfWeek: [3], startTime: '06:00', endTime: '07:00' }, false)
    await page.goto(`/manager/classes/${draft.id}`)
    await info.getByRole('button', { name: 'Xóa lớp nháp' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Xóa lớp' }).click()
    await expect(page).toHaveURL(/\/manager\/classes$/)
    await expect(page.getByText('Đã xóa lớp nháp')).toBeVisible()
    await page.getByRole('textbox', { name: 'Tìm lớp' }).or(page.getByRole('searchbox', { name: 'Tìm lớp' })).fill(draft.name)
    await page.keyboard.press('Enter')
    await expect(page.getByText('Không có lớp phù hợp với bộ lọc.')).toBeVisible()
  })

})

test.describe('independent scheduling on an owned stack', () => {
  installWriteGuard({ whenNotOwned: 'skip' })

  test('desk enrollment: free, QR, cash, duplicates, full class and same sport', async ({ page, request }) => {
    test.setTimeout(90_000)
    const free = await createClass(request, {
      ...GYM, coachId: COACH_MINH, name: `E2E Miễn phí ${RUN}`, price: 0, maxStudents: 5, daysOfWeek: [3], startTime: '11:00', endTime: '12:00',
    })
    const paid = await createClass(request, {
      ...GYM, coachId: COACH_MINH, name: `E2E Thu phí ${RUN}`, price: 500_000, maxStudents: 4, daysOfWeek: [4], startTime: '11:00', endTime: '12:00',
    })
    const yoga = await createClass(request, { name: `E2E Cùng môn ${RUN}`, daysOfWeek: [6], startTime: '14:00', endTime: '15:00' })
    const register = (suffix: string) => api<{ id: number; fullName: string; email: string }>(
      request, 'POST', '/api/members/register-on-behalf',
      { fullName: `Học viên ${suffix}`, email: `e2e-${suffix}-${RUN}@example.test`, gender: 'OTHER', dateOfBirth: '2000-05-01' },
      SEEDED_ACCOUNTS.receptionist.email)

    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    const choose = async (email: string, classId: number) => {
      await page.goto('/reception/counter')
      await page.getByLabel(/Tên, mã học viên/).fill(email)
      await page.getByRole('button', { name: 'Tra cứu' }).click()
      await page.getByRole('button', { name: new RegExp(email) }).click()
      await chooseOption(page.getByLabel('Loại đơn'), 'Đăng ký lớp')
      const record = await getClass(request, classId)
      await chooseOption(page.getByRole('combobox', { name: 'Lớp học' }), new RegExp(record.name))
    }
    const submit = page.getByRole('button', { name: 'Xác nhận đăng ký' })
    const summary = page.getByRole('region', { name: 'Lớp đã chọn' })
    const enrollments = countRequests(page, 'POST', /^\/api\/enrollments$/)

    const freeMember = await register('free')
    await choose(freeMember.email, free.id)
    await expect(summary).toContainText('Còn 5/5 chỗ')
    await expect(page.getByLabel('Phương thức thanh toán')).toHaveCount(0)
    await submit.dblclick()
    await expect(page.getByRole('status').filter({ hasText: 'Đã đăng ký lớp miễn phí' })).toBeVisible()
    await expect(summary).toContainText('Còn 4/5 chỗ')
    expect(enrollments).toHaveLength(1)
    expect((await getClass(request, free.id)).roster.map((item) => item.memberId)).toEqual([freeMember.id])

    const qrMember = await register('qr')
    await choose(qrMember.email, paid.id)
    await chooseOption(page.getByLabel('Phương thức thanh toán'), 'Chuyển khoản VietQR')
    await submit.click()
    await expect(page).toHaveURL(/reception\/orders\?orderId=\d+/)
    await expect(page.getByRole('img', { name: 'Mã VietQR thanh toán tại quầy' })).toBeVisible()
    // A QR code is not a payment: the seat is held and the member is not on the roster.
    let state = await getClass(request, paid.id)
    expect(state.enrolledCount).toBe(1)
    expect(state.roster).toEqual([])

    await choose(qrMember.email, paid.id)
    await submit.click()
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể đăng ký' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Mở đơn / })).toBeVisible()
    expect((await getClass(request, paid.id)).enrolledCount).toBe(1)

    const cashMember = await register('cash')
    await choose(cashMember.email, paid.id)
    await chooseOption(page.getByLabel('Phương thức thanh toán'), 'Tiền mặt')
    await submit.click()
    await expect(page).toHaveURL(/reception\/orders\?orderId=\d+/)
    await page.getByRole('button', { name: 'Thu tiền mặt' }).click()
    await page.getByLabel(/Tiền khách đưa/).fill('500000')
    await page.getByRole('button', { name: 'XÁC NHẬN THU TIỀN MẶT' }).click()
    await expect(page.getByRole('button', { name: /Hoàn tất & Đóng/i })).toBeVisible()
    state = await getClass(request, paid.id)
    expect(state.roster.map((item) => item.memberId)).toEqual([cashMember.id])

    // Fill the remaining seats after the QR hold and the cash payment.
    for (const suffix of ['seatthree', 'seatfour']) {
      const member = await register(suffix)
      await api(request, 'POST', '/api/enrollments', {
        classId: paid.id, memberId: member.id, paymentMethod: 'CASH',
      }, SEEDED_ACCOUNTS.receptionist.email)
    }
    const lateMember = await register('late')
    await choose(lateMember.email, paid.id)
    await expect(summary).toContainText('Lớp đã hết chỗ')
    await expect(submit).toBeDisabled()

    // The seeded member already studies Yoga in another class.
    await choose(SEEDED_ACCOUNTS.member.email, yoga.id)
    await submit.click()
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể đăng ký' })).toBeVisible()
    expect((await getClass(request, yoga.id)).enrolledCount).toBe(0)
  })

  test('a room closure is shown in the correct afternoon slot of the room view only', async ({ page, request }) => {
    const day = daysFromToday(3)
    await api(request, 'POST', '/api/room-closures', {
      roomId: 1, closureType: 'MAINTENANCE', startsAt: `${day}T13:00:00+07:00`, endsAt: `${day}T15:00:00+07:00`,
      reason: `Bảo trì lọc nước ${RUN}`, sessionActions: [],
    })
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/schedule')
    await page.getByLabel('Đi tới ngày').fill(displayDate(day))
    await page.getByRole('button', { name: 'Đi tới' }).click()
    const block = page.getByRole('note', { name: new RegExp(`Khóa phòng .*13:00–15:00 · Bảo trì lọc nước ${RUN}`) })
    await expect(block).toBeVisible()
    const grid = page.getByRole('group', { name: 'Lịch tuần theo giờ' }).filter({ visible: true })
    await expect(grid.getByTestId('shift-afternoon-' + day).getByRole('note')).toContainText('Bảo trì lọc nước')
    await page.getByRole('button', { name: 'Theo HLV' }).click()
    await expect(grid).toBeVisible()
    await expect(block).toHaveCount(0)
  })

  test('closures made on the closure screens reach the center schedule and the class preview', async ({ page }) => {
    test.setTimeout(90_000) // four screens, and a closure and a holiday created and removed
    const errors = trackPageErrors(page)
    const day = daysFromToday(45)
    const weekdayNumber = new Date(`${day}T00:00:00Z`).getUTCDay()
    const weekday = weekdayNumber === 0 ? 'Chủ nhật' : `Thứ ${weekdayNumber + 1}`
    const previewClass = async () => {
      await page.goto('/manager/classes/new')
      const form = await fillClassForm(page, { name: `Chặn ${RUN}`, size: '12', startTime: '09:00', endTime: '10:00', weekday })
      await pickDate(field(form, 'Ngày khai giảng'), day)
      await form.getByRole('button', { name: 'Xem trước lịch' }).click()
      return page.getByLabel('Danh sách buổi dự kiến')
    }
    const openWeek = async () => {
      await page.goto('/manager/schedule')
      await page.getByLabel('Đi tới ngày').fill(displayDate(day))
      await page.getByRole('button', { name: 'Đi tới' }).click()
    }
    await loginCached(page, SEEDED_ACCOUNTS.manager)

    const note = `Khóa phòng tập ${RUN}`
    await page.goto('/manager/room-closures')
    await page.getByRole('button', { name: 'Tạo lịch khóa phòng' }).click()
    await chooseOption(page.getByTestId('closure-room'), 'Studio Yoga A1')
    await pickDate(page.getByTestId('closure-start-date'), day)
    await page.getByLabel('Giờ bắt đầu').fill('08:00')
    await page.getByLabel('Giờ kết thúc').fill('11:00')
    await page.getByTestId('closure-note').fill(note)
    await page.getByRole('button', { name: 'Xem trước buổi trùng' }).click()
    await page.getByRole('button', { name: 'Lưu lịch khóa phòng' }).click()
    await expect(page.getByText('Đã tạo lịch khóa phòng')).toBeVisible()

    const block = page.getByRole('note', { name: new RegExp(`08:00–11:00 · ${note}`) })
    await openWeek()
    await expect(block).toBeVisible()
    const blocked = await previewClass()
    await expect(blocked.getByText('Phòng bị khóa').first()).toBeVisible()
    await expect(blocked.getByText('(Bảo trì)').first()).toBeVisible()

    await page.goto('/manager/room-closures')
    await page.locator('tr', { hasText: note }).getByRole('button', { name: /Hủy lịch khóa/ }).click()
    await page.getByTestId('confirm-destructive').click()
    await expect(page.getByText('Đã hủy lịch khóa phòng')).toBeVisible()
    await openWeek()
    await expect(page.getByRole('status').filter({ hasText: displayDate(day).slice(6) }).first()).toBeVisible()
    await expect(block).toHaveCount(0)

    const holiday = `Nghỉ thử ${RUN}`
    await page.goto('/manager/holidays')
    await page.getByRole('button', { name: 'Thêm ngày nghỉ lễ' }).click()
    await page.getByLabel('Tên ngày nghỉ lễ').fill(holiday)
    await pickDate(page.getByTestId('closure-start-date'), day)
    await page.getByRole('button', { name: 'Xem trước buổi trùng' }).click()
    await page.getByRole('button', { name: 'Lưu ngày nghỉ lễ' }).click()
    await expect(page.locator('tr', { hasText: holiday })).toBeVisible()

    // The holiday is skipped: the first generated session moves to the following week.
    const skipped = await previewClass()
    await expect(skipped).toContainText(displayDate(daysFromToday(52)))
    await expect(skipped).not.toContainText(displayDate(day))

    await page.goto('/manager/holidays')
    await chooseOption(page.getByLabel('Lọc theo năm'), new RegExp(day.slice(0, 4)))
    await page.locator('tr', { hasText: holiday }).getByRole('button', { name: 'Xóa' }).click()
    await page.getByTestId('confirm-destructive').click()
    await expect(page.getByText('Đã xóa ngày nghỉ lễ')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('[intercepted] class creation over a lost connection can be retried without creating twice', async ({ page, request }) => {
    test.setTimeout(90000)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    const total = async (name: string) =>
      (await api<{ totalCount: number }>(request, 'GET', `/api/classes?search=${encodeURIComponent(name)}`)).totalCount
    const submit = async (weekday: string, name: string) => {
      await page.goto('/manager/classes/new')
      const form = await fillClassForm(page, { name, size: '12', startTime: '06:00', endTime: '07:00', weekday })
      await form.getByRole('button', { name: 'Xem trước lịch' }).click()
      await expect(page.getByText('Không có xung đột')).toBeVisible()
      return form
    }
    const retry = async (form: Locator) => {
      await form.getByRole('button', { name: 'Xem trước lịch' }).click()
      await form.getByRole('button', { name: 'Tạo lớp', exact: true }).click()
    }

    // The request never reaches the server: the retry creates the one class.
    const unsent = `E2E Chưa gửi ${RUN}`
    let form = await submit('Thứ 6', unsent)
    await page.route('**/api/classes', (route) => route.request().method() === 'POST' ? route.abort() : route.continue())
    await form.getByRole('button', { name: 'Tạo lớp', exact: true }).click()
    await expect(page.getByText('Chưa xác nhận được kết quả tạo lớp')).toBeVisible()
    expect(await total(unsent)).toBe(0)
    await page.unroute('**/api/classes')
    await retry(form)
    await expect(page).toHaveURL(/\/manager\/classes\/\d+$/)
    expect(await total(unsent)).toBe(1)

    // The server creates the class and the answer is lost: the retry must not send a second one.
    const lost = `E2E Mất phản hồi ${RUN}`
    form = await submit('Thứ 7', lost)
    const posts = countRequests(page, 'POST', /^\/api\/classes$/)
    await page.route('**/api/classes', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await route.fetch()
      await route.abort()
    })
    await form.getByRole('button', { name: 'Tạo lớp', exact: true }).click()
    await expect(page.getByText('Chưa xác nhận được kết quả tạo lớp')).toBeVisible()
    await page.unroute('**/api/classes')
    await retry(form)
    await expect(page.getByText('Lớp này đã có trong danh sách')).toBeVisible()
    expect(posts).toHaveLength(1)
    expect(await total(lost)).toBe(1)
    await page.getByRole('button', { name: 'Mở lớp đã tạo' }).click()
    await expect(page).toHaveURL(/\/manager\/classes\/\d+$/)
    await expect(page.getByRole('heading', { name: lost })).toBeVisible()
  })

  test('[intercepted] desk enrollment: overlapping timetable, lost connection and an expired order', async ({ page, request }) => {
    test.setTimeout(200_000)
    const gym = await createClass(request, {
      ...GYM, coachId: COACH_MINH, name: `E2E Gym Chủ nhật ${RUN}`, price: 0, daysOfWeek: [7], startTime: '11:00', endTime: '12:00',
    })
    const clash = await createClass(request, { name: `E2E Yoga Chủ nhật ${RUN}`, daysOfWeek: [7], startTime: '11:00', endTime: '12:00' })
    const register = (suffix: string) => api<{ id: number; email: string }>(
      request, 'POST', '/api/members/register-on-behalf',
      { fullName: `Học viên ${suffix}`, email: `e2e-${suffix}-${RUN}@example.test`, gender: 'OTHER', dateOfBirth: '2000-05-01' },
      SEEDED_ACCOUNTS.receptionist.email)

    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    const choose = async (email: string, classId: number) => {
      await page.goto('/reception/counter')
      await page.getByLabel(/Tên, mã học viên/).fill(email)
      await page.getByRole('button', { name: 'Tra cứu' }).click()
      await page.getByRole('button', { name: new RegExp(email) }).click()
      await chooseOption(page.getByLabel('Loại đơn'), 'Đăng ký lớp')
      const record = await getClass(request, classId)
      await chooseOption(page.getByRole('combobox', { name: 'Lớp học' }), new RegExp(record.name))
    }
    const submit = page.getByRole('button', { name: 'Xác nhận đăng ký' })
    const refused = page.getByRole('alert').filter({ hasText: 'Không thể đăng ký' })
    const unknown = page.getByRole('alert').filter({ hasText: 'Chưa xác nhận được kết quả đăng ký' })
    const held = async () => (await getClass(request, clash.id)).enrolledCount

    // Different sport, same hours: refused by the server for the timetable.
    const busy = await register('overlap')
    await choose(busy.email, gym.id)
    await submit.click()
    await expect(page.getByRole('status').filter({ hasText: 'Đã đăng ký lớp miễn phí' })).toBeVisible()
    await choose(busy.email, clash.id)
    await submit.click()
    await expect(refused).toContainText(/trùng/i)
    expect(await held()).toBe(0)

    // The request never reaches the server: nothing is held and sending again works.
    const offline = await register('offline')
    await choose(offline.email, clash.id)
    await page.route('**/api/enrollments', (route) => route.abort())
    await submit.click()
    await expect(unknown).toBeVisible()
    expect(await held()).toBe(0)
    await page.unroute('**/api/enrollments')
    await submit.click()
    await expect(page).toHaveURL(/reception\/orders\?orderId=\d+/)
    expect(await held()).toBe(1)

    // The server registers and the answer is lost: the open order is offered and no second one is made.
    const lost = await register('lost')
    await choose(lost.email, clash.id)
    await page.route('**/api/enrollments', async (route) => {
      await route.fetch()
      await route.abort()
    })
    await submit.click()
    await expect(unknown).toBeVisible()
    const openOrder = page.getByRole('button', { name: /^Mở đơn / })
    await expect(openOrder).toHaveCount(1)
    expect(await held()).toBe(2)
    await page.unroute('**/api/enrollments')
    await submit.click()
    await expect(refused).toBeVisible()
    await expect(openOrder).toHaveCount(1)
    expect(await held()).toBe(2)

    // The payment window of that order passes (moved back in the disposable database).
    await openOrder.click()
    await expect(page.getByRole('button', { name: 'Thu tiền mặt' })).toBeVisible()
    const orderId = Number(new URL(page.url()).searchParams.get('orderId'))
    execOwnedSql(`UPDATE orders SET created_at = now() - interval '20 minutes', expires_at = now() - interval '5 minutes' WHERE id = ${orderId};\n`)
    await page.reload()
    await expect(page.getByRole('status').filter({ hasText: 'Hết hạn' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Thu tiền mặt' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Tạo mã VietQR' })).toHaveCount(0)
    await expect(page.getByRole('img', { name: 'Mã VietQR thanh toán tại quầy' })).toHaveCount(0)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const cash = await request.post(`${E2E_API_BASE_URL}/api/orders/${orderId}/cash`, {
      data: { amountReceived: 500_000 }, headers: { Authorization: `Bearer ${token}` },
    })
    expect(cash.ok()).toBe(false)
    expect((await getClass(request, clash.id)).roster).toEqual([])

    // The expiry job is off by default in Development. With PaymentJobs__Enabled=true the seat is released too.
    if (process.env.PaymentJobs__Enabled === 'true') {
      await expect.poll(held, { timeout: 130_000, intervals: [5_000] }).toBe(1)
      await choose(lost.email, clash.id)
      await submit.click()
      await expect(page).toHaveURL(/reception\/orders\?orderId=\d+/)
      expect(Number(new URL(page.url()).searchParams.get('orderId'))).not.toBe(orderId)
      expect(await held()).toBe(2)
    }
  })
})

test.describe('closure planning on an owned stack', () => {
  installWriteGuard({ whenNotOwned: 'skip' })

  test('a room block moves a session only after a free slot is selected', async ({ page, request }) => {
    const created = await createClass(request, {
      name: `E2E room ${RUN}`, startDate: daysFromToday(180), startTime: '10:00', endTime: '11:00',
    })
    const before = await getClass(request, created.id)
    const first = before.sessions[0]
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/room-closures')
    await page.getByTestId('new-closure').click()
    await chooseOption(page.getByTestId('closure-room'), 'Studio Yoga A1')
    await pickDate(page.getByTestId('closure-start-date'), vnDate(first.startsAt))
    await page.getByTestId('preview-closure').click()
    await chooseOption(page.getByTestId('closure-action-' + first.id), 'Đổi phòng hoặc dời lịch')
    const submit = page.getByRole('dialog').locator('button[type="submit"]')
    await expect(submit).toBeDisabled()
    await page.getByTestId('slot-grid').locator('button:enabled').first().click()
    const saved = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/room-closures' && response.request().method() === 'POST')
    await submit.click()
    const response = await saved
    expect(response.status(), await response.text()).toBe(201)
    const after = await getClass(request, created.id)
    const moved = after.sessions.find(s => s.id === first.id)
    expect(moved?.status).toBe('SCHEDULED')
    expect([moved?.roomId, moved?.startsAt]).not.toEqual([first.roomId, first.startsAt])
  })

  test('a holiday moves the original session after the last one without creating an extra', async ({ page, request }) => {
    const created = await createClass(request, {
      name: `E2E holiday ${RUN}`, startDate: daysFromToday(160), daysOfWeek: [4], startTime: '08:00', endTime: '09:00',
    })
    const before = await getClass(request, created.id)
    const first = before.sessions[0]
    const lastStart = Math.max(...before.sessions.map(s => Date.parse(s.startsAt)))
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto('/manager/holidays')
    await page.getByTestId('new-closure').click()
    await page.getByTestId('holiday-name').fill(`Nghỉ thử ${RUN}`)
    await pickDate(page.getByTestId('closure-start-date'), vnDate(first.startsAt))
    await page.getByTestId('preview-closure').click()
    const submit = page.getByRole('dialog').locator('button[type="submit"]')
    await expect(page.getByTestId('push-all')).toBeVisible()
    await expect(submit).toBeDisabled()
    await page.getByTestId('push-all').click()
    const saved = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/api/holiday-closures' && response.request().method() === 'POST')
    await submit.click()
    const response = await saved
    expect(response.status(), await response.text()).toBe(201)
    const after = await getClass(request, created.id)
    expect(after.sessions).toHaveLength(before.sessions.length)
    const moved = after.sessions.find(s => s.id === first.id)
    expect(moved?.status).toBe('SCHEDULED')
    expect(Date.parse(moved!.startsAt)).toBeGreaterThan(lastStart)
  })
})

test.describe('demo draft', () => {
  installWriteGuard({ whenNotOwned: 'skip' })

  test('seeded volleyball draft has a complete schedule and can open', async ({ request }) => {
    const draft = await getClass(request, 10)
    expect(draft.sessions).toHaveLength(12)
    const opened = await api<ClassRecord>(request, 'POST', '/api/classes/10/open')
    expect(opened.status).toBe('OPEN')
  })
})

test.describe('repairing an incomplete draft', () => {
  installWriteGuard({ whenNotOwned: 'skip' })

  test('editing a partial schedule restores every required session before opening', async ({ page, request }) => {
    const draft = await createClass(request, {
      name: `E2E Repair ${RUN}`, daysOfWeek: [3], startTime: '06:00', endTime: '07:00',
    }, false)
    expect(draft.sessions.length).toBeGreaterThan(2)
    execOwnedSql(`DELETE FROM sessions WHERE class_id = ${draft.id} AND status = 'DRAFT' AND seq_no > 2;\n`)
    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await page.goto(`/manager/classes/${draft.id}`)
    const info = page.getByRole('region', { name: 'Thông tin lớp' })
    await info.getByRole('button', { name: 'Sửa thông tin' }).click()
    const editor = page.getByRole('dialog', { name: 'Sửa lớp nháp' })
    await expect(editor.getByRole('checkbox')).toBeChecked()
    const saved = page.waitForResponse(res => res.url().endsWith(`/api/classes/${draft.id}`) && res.request().method() === 'PUT')
    await editor.getByRole('button', { name: 'Lưu' }).click()
    const response = await saved
    expect(response.ok(), await response.text()).toBeTruthy()
    const repaired = await getClass(request, draft.id)
    expect(repaired.sessions).toHaveLength(draft.sessions.length)
    const opened = await api<ClassRecord>(request, 'POST', `/api/classes/${draft.id}/open`)
    expect(opened.status).toBe('OPEN')
  })
})
