/**
 * Staff workflow corrections against the real backend: a ticket created for a member, a registration that hits an
 * existing email, and giving a session back to the coach of the class.
 *
 * Writes data, so it runs only on the disposable database of the isolated runner:
 *   node e2e/runner.mjs --shared-only staff-workflow-corrections-live.spec.ts
 */
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  isBackendReady,
  loginCached,
  SEEDED_ACCOUNTS,
} from '../helpers/auth.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

installWriteGuard()

/** Seeded catalog ids of docs/db/seed-dev.sql (same ones as class-scheduling.spec.ts). */
const YOGA = { courseId: 3, roomId: 2 }
const COACH_HOA = 3

const RUN = Date.now().toString(36)
const vnDate = (instant: number | string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(instant))
const daysFromToday = (days: number) => vnDate(Date.now() + days * 86_400_000)
const displayDate = (iso: string) => iso.split('-').reverse().join('/')

async function api<T>(
  request: APIRequestContext,
  method: 'GET' | 'POST',
  path: string,
  data?: unknown,
  email: string = SEEDED_ACCOUNTS.manager.email,
): Promise<T> {
  const token = await getApiToken(request, email)
  const response = await request.fetch(`${E2E_API_BASE_URL}${path}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(response.ok(), `${method} ${path} returned ${response.status()}: ${await response.text()}`).toBeTruthy()
  return (await response.json()) as T
}

interface MemberItem { id: number; email: string; fullName: string; memberCode: string }

async function findMember(request: APIRequestContext, email: string): Promise<MemberItem> {
  const page = await api<{ items: MemberItem[] }>(request, 'GET', `/api/members?search=${encodeURIComponent(email)}`)
  const found = page.items.find((item) => item.email === email)
  expect(found, `seeded member ${email}`).toBeTruthy()
  return found!
}

test.beforeEach(async ({ request }) => {
  // Cold logins and the first page loads of a fresh stack are slow; these tests also create data through the API first.
  test.setTimeout(120_000)
  test.skip(!(await isBackendReady(request)), 'Backend API http://localhost:5012/health/ready is not running')
})

test('a ticket created at the desk belongs to the member who was picked', async ({ page, request }) => {
  const member = await findMember(request, SEEDED_ACCOUNTS.member.email)
  const title = `E2E Phiếu tại quầy ${RUN}`
  await loginCached(page, SEEDED_ACCOUNTS.receptionist)
  await page.goto('/reception/support')
  await page.getByRole('button', { name: 'Tạo phiếu hộ học viên' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^Tìm học viên/).fill(member.email)
  await dialog.getByRole('button', { name: 'Tìm học viên', exact: true }).click()
  await dialog.getByRole('button', { name: new RegExp(member.memberCode) }).click()
  await dialog.getByLabel(/^Tiêu đề/).fill(title)
  await dialog.getByLabel('Nội dung phiếu').fill('Học viên nhờ lễ tân tạo phiếu hỗ trợ tại quầy.')
  const created = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/support-tickets' && r.request().method() === 'POST',
  )
  await dialog.getByRole('button', { name: 'Tạo phiếu', exact: true }).click()
  const response = await created
  expect(response.status()).toBe(201)
  expect(response.request().postDataJSON()).toMatchObject({ ownerId: member.id })
  const ticket = (await response.json()) as { id: number; ownerId: number }
  expect(ticket.ownerId).toBe(member.id)

  // The member sees it in their own tickets, so the owner is the member and not the receptionist.
  const own = await api<{ items: { id: number }[] }>(
    request, 'GET', '/api/support-tickets', undefined, SEEDED_ACCOUNTS.member.email,
  )
  expect(own.items.map((item) => item.id)).toContain(ticket.id)
})

test.describe('registration with an email that already exists', () => {
  async function submitRegistration(page: Page, email: string) {
    await loginCached(page, SEEDED_ACCOUNTS.receptionist)
    await page.goto('/reception/counter')
    await page.getByRole('button', { name: 'Thêm học viên' }).click()
    await page.getByLabel('Họ và tên').fill('Người Trùng Email')
    await page.getByLabel('Email (định danh duy nhất)').fill(email)
    // The birth date is a calendar popover, not a text input: pick April 2000, day 11.
    await page.getByLabel('Ngày sinh').click()
    await page.getByRole('button', { name: /^Tháng \d+, \d+$/ }).click()
    await page.getByRole('button', { name: 'Thg 4', exact: true }).click()
    await page.getByRole('button', { name: /^Tháng \d+, \d+$/ }).click()
    await page.getByRole('button', { name: '2000', exact: true }).click()
    await page.getByRole('button', { name: '11', exact: true }).first().click()
    await page.getByRole('combobox', { name: /^Giới tính/ }).click()
    await page.getByRole('option', { name: 'Khác', exact: true }).click()
    const posted = page.waitForResponse((r) => r.url().endsWith('/api/members/register-on-behalf'))
    await page.getByRole('button', { name: 'Tạo tài khoản học viên', exact: true }).click()
    expect((await posted).status()).toBe(409)
  }

  test('an existing member email leads to that member profile', async ({ page, request }) => {
    const member = await findMember(request, SEEDED_ACCOUNTS.member.email)
    await submitRegistration(page, member.email)
    const error = page.getByTestId('desk-register-error')
    await expect(error).toContainText('đã thuộc một hồ sơ học viên')
    const profile = page.waitForResponse(
      (r) => new URL(r.url()).pathname === `/api/members/${member.id}` && r.request().method() === 'GET',
    )
    await error.getByRole('button', { name: 'Mở hồ sơ học viên đã có' }).click()
    expect((await profile).status()).toBe(200)
    await expect(page.getByText(member.memberCode).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Tạo tài khoản học viên', exact: true })).toHaveCount(0)
  })

  test('an email of a staff account is explained and offers no member profile', async ({ page }) => {
    await submitRegistration(page, SEEDED_ACCOUNTS.coach.email)
    const error = page.getByTestId('desk-register-error')
    await expect(error).toContainText('không phải học viên')
    await expect(error.getByRole('button', { name: 'Mở hồ sơ học viên đã có' })).toHaveCount(0)
  })
})

test('the coach of the class can take a substituted session back', async ({ page, request }) => {
  const name = `E2E Trả buổi ${RUN}`
  const created = await api<{ id: number }>(request, 'POST', '/api/classes', {
    ...YOGA,
    name,
    coachId: COACH_HOA,
    startDate: daysFromToday(21),
    daysOfWeek: [1],
    startTime: '07:00',
    endTime: '08:00',
    maxStudents: 12,
    price: 500_000,
  })
  await api(request, 'POST', `/api/classes/${created.id}/open`)
  const sessionOf = async () =>
    (await api<{ sessions: { id: number; startsAt: string; coachId: number; isSubstitute: boolean }[] }>(
      request, 'GET', `/api/classes/${created.id}`)).sessions[0]
  const session = await sessionOf()
  expect(session.coachId).toBe(COACH_HOA)

  await loginCached(page, SEEDED_ACCOUNTS.manager)
  await page.goto('/manager/schedule')
  const dialog = page.getByRole('dialog', { name: new RegExp(`${name} · Buổi`) })
  const openSession = async () => {
    await page.getByLabel('Đi tới ngày').fill(displayDate(vnDate(session.startsAt)))
    await page.getByRole('button', { name: 'Đi tới' }).click()
    const card = page.getByRole('button', { name: new RegExp(name) })
    await expect(card).toBeVisible()
    await card.click()
    await dialog.getByRole('button', { name: 'Dạy thay' }).click()
    return dialog.getByRole('form', { name: 'Gán dạy thay' })
  }
  const coach = (form: Locator) => form.getByRole('combobox', { name: /^Huấn luyện viên dạy thay/ })
  // Substitute first. Any other coach will do: the names behind the seeded ids are not assumed.
  let form = await openSession()
  await coach(form).click()
  const others = page.getByRole('option').filter({ hasNotText: /Chọn Huấn luyện viên|\(phụ trách lớp\)/ })
  const substituteName = ((await others.first().textContent()) ?? '').trim()
  expect(substituteName).not.toBe('')
  await others.first().click()
  await form.getByLabel(/^Lý do\s*\*?$/).fill('Huấn luyện viên chính nghỉ đột xuất')
  await form.getByRole('button', { name: 'Gán dạy thay' }).click()
  await expect(page.getByText('Đã gán Huấn luyện viên dạy thay')).toBeVisible()
  const substituted = await sessionOf()
  expect(substituted.coachId).not.toBe(COACH_HOA)
  expect(substituted.isSubstitute).toBe(true)

  // The coach teaching the session now is not offered; the class coach is, marked as such.
  form = await openSession()
  await coach(form).click()
  await expect(page.getByRole('option', { name: substituteName, exact: true })).toHaveCount(0)
  const classCoach = page.getByRole('option', { name: /\(phụ trách lớp\)$/ })
  await expect(classCoach).toHaveCount(1)
  await classCoach.click()
  await form.getByLabel(/^Lý do\s*\*?$/).fill('Huấn luyện viên chính đã quay lại')
  await form.getByRole('button', { name: 'Gán dạy thay' }).click()
  await expect(page.getByText('Đã trả buổi học về Huấn luyện viên phụ trách')).toBeVisible()
  const restored = await sessionOf()
  expect(restored.coachId).toBe(COACH_HOA)
  expect(restored.isSubstitute).toBe(false)
})
