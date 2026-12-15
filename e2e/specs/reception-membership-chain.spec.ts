import { expect, test, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { displayDate } from '../helpers/date-math.ts'
import { execOwnedSql, runGuardedSql } from '../helpers/integration/db.ts'
import { addDays, vnToday } from '../helpers/vn-date.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

// Adjusts the seeded membership chain of one member and restores it: runs only on the disposable stack of e2e/runner.mjs.
installWriteGuard()

/**
 * SCMS-88 F07/F18 (UC15, UC16), compatible with PR #122: the compensation is applied by the server to the LAST ACTIVE /
 * PENDING_START membership of the chain, whichever membership id the desk sends. Member Mai is seeded with an ACTIVE
 * 1-month membership followed by a PENDING_START 3-month renewal, so the tail is NOT the membership the desk detail
 * shows as "current". The tests read the chain from the owned database and never assume a date or an order.
 */
const MAI = 'member.mai@kinetra.local'
const REASON = 'Bù ngày do bảo trì phòng tập'

interface ChainRow { id: number; status: string; start: string; end: string }
interface AdjustedDto { id: number; planId?: number; planName?: string; status: string; startDate: string; endDate: string }

function chain(statuses = `'ACTIVE', 'PENDING_START'`): ChainRow[] {
  const out = runGuardedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT m.id, m.status, to_char(m.start_date, 'YYYY-MM-DD'), to_char(m.end_date, 'YYYY-MM-DD')
FROM memberships m JOIN users u ON u.id = m.member_id
WHERE u.email = '${MAI}' AND m.status IN (${statuses}) ORDER BY m.start_date, m.id;
`)
  return out.trim().split('\n').filter(Boolean).map((line) => {
    const [id, status, start, end] = line.split('|')
    return { id: Number(id), status, start, end }
  })
}

/** Adjustment rows of this spec: [membership id, days]. */
function adjustments(): Array<[number, number]> {
  const out = runGuardedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT membership_id, days FROM membership_adjustments WHERE reason = '${REASON}' ORDER BY id;
`)
  return out.trim().split('\n').filter(Boolean).map((line) => line.split('|').map(Number) as [number, number])
}

/** Entity ids of the audit rows this spec wrote (the audit log is append-only: the rows stay, the test only reads them). */
function auditedMembershipIds(): number[] {
  const out = runGuardedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT entity_id FROM audit_logs WHERE action = 'MEMBERSHIP_DAYS_ADJUSTED' AND reason = '${REASON}' ORDER BY id;
`)
  return out.trim().split('\n').filter(Boolean).map(Number)
}

function insertUnpaidAfter(tail: ChainRow): number {
  const out = execOwnedSql(`\\pset tuples_only on
\\pset format unaligned
INSERT INTO memberships (member_id, plan_id, duration_days, start_date, end_date, price, status)
SELECT member_id, plan_id, duration_days, end_date + 1, end_date + 30, price, 'PENDING_PAYMENT' FROM memberships WHERE id = ${tail.id}
RETURNING id, to_char(start_date, 'YYYY-MM-DD'), to_char(end_date, 'YYYY-MM-DD');
`)
  return Number(out.trim().split('\n').find((line) => /^\d+\|/.test(line))?.split('|')[0])
}

function row(id: number): { status: string; start: string; end: string } {
  const out = runGuardedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT status, to_char(start_date, 'YYYY-MM-DD'), to_char(end_date, 'YYYY-MM-DD') FROM memberships WHERE id = ${id};
`)
  const [status, start, end] = out.trim().split('\n').filter(Boolean)[0].split('|')
  return { status, start, end }
}

/** Plan of a membership, read from the owned database (the source of truth for the names the screen must show). */
function planOf(membershipId: number): { id: number; name: string } {
  const out = runGuardedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT p.id, p.name FROM memberships m JOIN membership_plans p ON p.id = m.plan_id WHERE m.id = ${membershipId};
`)
  const [id, ...name] = out.trim().split('\n').filter(Boolean)[0].split('|')
  return { id: Number(id), name: name.join('|') }
}

/** The compensation dialog has two steps: the form ("Xem lại và xác nhận") and the confirmation ("Xác nhận cộng bù"). */
async function submitAdjustment(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
  await expect(page.getByTestId('adjust-confirm')).toBeVisible()
  await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
}

async function openDialogFor(page: Page): Promise<void> {
  await page.goto('/reception/counter')
  await expect(page.getByRole('heading', { name: 'Phục vụ tại quầy' })).toBeVisible({ timeout: 10_000 })
  await page.getByLabel(/Tên, mã học viên/).fill(MAI)
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await page.getByRole('button', { name: new RegExp(MAI.replace('.', '\\.')) }).click()
  await page.getByRole('button', { name: 'Cộng bù ngày gói' }).click()
  await expect(page.getByRole('heading', { name: 'Cộng bù ngày gói thành viên' })).toBeVisible()
}

test.describe.configure({ mode: 'serial' })

test.describe('SCMS-88 F07/F18: compensation is applied by the server to the last membership of the chain', () => {
  let original: ChainRow[] = []

  function restore() {
    // Put the chain back (the audit log is append-only and stays) and drop the rows this spec created.
    execOwnedSql(`DELETE FROM membership_adjustments WHERE reason = '${REASON}';
DELETE FROM memberships WHERE status = 'PENDING_PAYMENT' AND member_id = (SELECT id FROM users WHERE email = '${MAI}')
  AND id NOT IN (${original.map((r) => r.id).join(',')});\n`)
    for (const r of original) {
      execOwnedSql(`UPDATE memberships SET status = '${r.status}', start_date = DATE '${r.start}', end_date = DATE '${r.end}' WHERE id = ${r.id};\n`)
    }
  }

  test.beforeAll(() => {
    original = chain()
    expect(original.map((r) => r.status), 'the dev seed gives Mai an active membership and a queued renewal').toEqual(['ACTIVE', 'PENDING_START'])
    expect(original[1].end > original[0].end).toBe(true)
  })
  test.afterEach(() => restore())
  test.afterAll(() => restore())

  test('the dialog shows the current end and the end of the chain tail, says the server picks the last membership, and validates the reason as 5-500 characters', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const [active, queued] = original
    const adjustPosts: string[] = []
    page.on('request', (req) => {
      if (/\/api\/memberships\/\d+\/adjust-days$/.test(req.url()) && req.method() === 'POST') adjustPosts.push(req.postData() ?? '')
    })

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await expect(page.getByTestId('adjust-chain-summary')).toContainText('Gói đang hiệu lực hết hạn')
    await expect(page.getByTestId('adjust-target-end')).toHaveText(displayDate(active.end))
    // The end of the chain comes from the queued renewal (preview), not from the first active membership.
    await expect(page.getByTestId('adjust-chain-end')).toHaveText(displayDate(queued.end))
    // The old claims are gone: nothing says the days go to the active membership or that the last one cannot be targeted.
    const note = page.getByTestId('adjust-target-note')
    await expect(note).toContainText('gói cuối cùng của chuỗi')
    await expect(note).toContainText('hệ thống tự xác định')
    await expect(note).not.toContainText('chưa cho chọn')
    await expect(page.getByRole('dialog')).not.toContainText('Hạn mới của gói được cộng bù')
    // The client does not pre-compute the authoritative result.
    await expect(page.getByTestId('adjust-new-end')).toHaveCount(0)
    await expect(page.getByTestId('adjust-target-new-end')).toHaveCount(0)

    const days = page.getByRole('spinbutton')
    await days.fill('7')
    await expect(page.getByTestId('adjust-cap-note')).toHaveCount(0)
    // 90 more days push the chain past the 180-day purchase cap: allowed, and said so.
    await days.fill('90')
    const remaining = Math.round((Date.parse(`${addDays(queued.end, 90)}T00:00:00Z`) - Date.parse(`${vnToday()}T00:00:00Z`)) / 86_400_000) + 1
    expect(remaining).toBeGreaterThan(180)
    await expect(page.getByTestId('adjust-cap-note')).toHaveText('Vượt trần 180 ngày, cộng bù được phép.')
    await days.fill('7')

    const reason = page.getByLabel(/Lý do cộng bù/)
    await expect(reason).toHaveAttribute('maxlength', '500')
    const submit = page.getByRole('button', { name: 'Xem lại và xác nhận' })
    await reason.fill('abcd')
    await submit.click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Vui lòng nhập lý do (5–500 ký tự)')
    await reason.fill('x'.repeat(501))
    expect((await reason.inputValue()).length).toBeLessThanOrEqual(500)
    await expect(page.getByText(/Lý do cộng bù \* \(\d+\/500\)/)).toBeVisible()
    await reason.fill('     ')
    await submit.click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Vui lòng nhập lý do (5–500 ký tự)')
    expect(adjustPosts, 'no invalid reason reaches the API').toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('UC16: the desk sends the current membership id, the server adjusts the tail, answers with it, and the screen shows that answer', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const [active, queued] = original
    const sent: Array<{ url: string; body: unknown }> = []
    page.on('request', (req) => {
      if (/\/api\/memberships\/\d+\/adjust-days$/.test(req.url()) && req.method() === 'POST') sent.push({ url: req.url(), body: req.postDataJSON() })
    })
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await page.getByRole('spinbutton').fill('7')
    await page.getByLabel(/Lý do cộng bù/).fill(`  ${REASON}  `)
    const response = page.waitForResponse((res) => /\/api\/memberships\/\d+\/adjust-days$/.test(res.url()) && res.request().method() === 'POST')
    await submitAdjustment(page)
    const res = await response
    expect(res.status()).toBe(200)

    // Request: the trimmed reason; the id is the membership the desk detail shows (no client-side tail guess).
    expect(sent).toHaveLength(1)
    expect(sent[0].body).toEqual({ addedDays: 7, reason: REASON })
    expect(sent[0].url.endsWith(`/api/memberships/${active.id}/adjust-days`)).toBe(true)

    // Response DTO describes the membership the server really adjusted: the queued tail, not the id that was sent.
    const dto = (await res.json()) as AdjustedDto
    expect(dto.id).toBe(queued.id)
    expect(dto.status).toBe('PENDING_START')
    expect(dto.startDate.slice(0, 10)).toBe(queued.start)
    expect(dto.endDate.slice(0, 10)).toBe(addDays(queued.end, 7))

    // Database: earlier memberships are untouched, the tail gained the days, the adjustment and the audit row point at the tail.
    expect(row(active.id)).toEqual({ status: 'ACTIVE', start: active.start, end: active.end })
    expect(row(queued.id)).toEqual({ status: 'PENDING_START', start: queued.start, end: addDays(queued.end, 7) })
    expect(adjustments()).toEqual([[queued.id, 7]])
    expect(auditedMembershipIds()).toEqual([queued.id])

    // The two memberships use DIFFERENT plans; the DTO carries the tail's plan id (its plan name may be empty: backend limitation).
    const tailPlan = planOf(queued.id)
    const activePlan = planOf(active.id)
    expect(tailPlan.id).not.toBe(activePlan.id)
    expect(dto.planId).toBe(tailPlan.id)

    // The screen shows the authoritative answer (adjusted membership and its new end), then refreshes. The plan name is the
    // TAIL's (resolved from the response's plan id when the name is empty), never the active membership's.
    const notice = page.getByText(/Đã cộng bù \+7 ngày vào gói/)
    await expect(notice.first()).toBeVisible()
    await expect(notice.first()).toContainText(`gói ${tailPlan.name} (chờ hiệu lực)`)
    await expect(notice.first()).not.toContainText(activePlan.name)
    await expect(notice.first()).toContainText(displayDate(addDays(queued.end, 7)))
    await expect(notice.first()).not.toContainText(displayDate(addDays(active.end, 7)))
    expect(pageErrors).toEqual([])
  })

  test('an unpaid membership queued after the tail shifts with the tail; paid memberships before it do not', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [active, queued] = original
    const unpaidId = insertUnpaidAfter(queued)
    expect(unpaidId).toBeGreaterThan(0)
    const unpaidBefore = row(unpaidId)
    expect(unpaidBefore.status).toBe('PENDING_PAYMENT')
    expect(unpaidBefore.start).toBe(addDays(queued.end, 1))

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await page.getByRole('spinbutton').fill('5')
    await page.getByLabel(/Lý do cộng bù/).fill(REASON)
    const response = page.waitForResponse((res) => /\/api\/memberships\/\d+\/adjust-days$/.test(res.url()) && res.request().method() === 'POST')
    await submitAdjustment(page)
    const dto = (await (await response).json()) as AdjustedDto
    // The unpaid membership is not part of the paid chain: the tail is still the queued PENDING_START one.
    expect(dto.id).toBe(queued.id)
    expect(dto.endDate.slice(0, 10)).toBe(addDays(queued.end, 5))
    expect(row(unpaidId)).toEqual({ status: 'PENDING_PAYMENT', start: addDays(unpaidBefore.start, 5), end: addDays(unpaidBefore.end, 5) })
    expect(row(active.id)).toEqual({ status: 'ACTIVE', start: active.start, end: active.end })
    expect(adjustments()).toEqual([[queued.id, 5]])
  })

  test('a chain without an ACTIVE membership (two PENDING_START): the desk sends the first, the server adjusts the last', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [first, queued] = original
    // Turn the active membership into a queued one: the chain now has no ACTIVE membership at all.
    execOwnedSql(`UPDATE memberships SET status = 'PENDING_START' WHERE id = ${first.id};\n`)
    expect(chain(`'ACTIVE'`)).toEqual([])
    expect(chain().map((r) => r.status)).toEqual(['PENDING_START', 'PENDING_START'])

    const sent: string[] = []
    page.on('request', (req) => {
      if (/\/api\/memberships\/\d+\/adjust-days$/.test(req.url()) && req.method() === 'POST') sent.push(req.url())
    })
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await expect(page.getByTestId('adjust-chain-summary')).toContainText('Gói chờ hiệu lực gần nhất hết hạn')
    await page.getByRole('spinbutton').fill('3')
    await page.getByLabel(/Lý do cộng bù/).fill(REASON)
    const response = page.waitForResponse((res) => /\/api\/memberships\/\d+\/adjust-days$/.test(res.url()) && res.request().method() === 'POST')
    await submitAdjustment(page)
    const res = await response
    expect(res.status()).toBe(200)
    const dto = (await res.json()) as AdjustedDto
    expect(sent[0].endsWith(`/api/memberships/${first.id}/adjust-days`)).toBe(true)
    expect(dto.id).toBe(queued.id)
    expect(row(first.id)).toEqual({ status: 'PENDING_START', start: first.start, end: first.end })
    expect(row(queued.id).end).toBe(addDays(queued.end, 3))
    expect(adjustments()).toEqual([[queued.id, 3]])
  })

  test('the API itself enforces the same 5-500 trimmed reason and the 1-90 day range', async ({ request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const token = await getApiToken(request, SEEDED_ACCOUNTS.manager.email)
    const url = `${E2E_API_BASE_URL}/api/memberships/${original[0].id}/adjust-days`
    const headers = { Authorization: `Bearer ${token}` }
    for (const reason of ['abcd', '    abcd    ', 'x'.repeat(501), '     ']) {
      const res = await request.post(url, { headers, data: { addedDays: 1, reason } })
      expect(res.status(), `reason of ${reason.trim().length} trimmed characters`).toBe(400)
    }
    for (const addedDays of [0, 91]) {
      expect((await request.post(url, { headers, data: { addedDays, reason: REASON } })).status(), `days ${addedDays}`).toBe(400)
    }
    // Nothing was written by the refused requests.
    expect(adjustments()).toEqual([])
    expect(row(original[0].id).end).toBe(original[0].end)
  })
  test('the adjusted plan name is never taken from the active membership: an unlisted tail plan gives a generic message with the real end date', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [active, queued] = original
    const tailPlan = planOf(queued.id)
    const activePlan = planOf(active.id)
    expect(tailPlan.id).not.toBe(activePlan.id)
    // The tail's plan is withdrawn from the public list, so its name cannot be resolved from any listed plan.
    try {
      execOwnedSql(`UPDATE membership_plans SET is_on_sale = FALSE WHERE id = ${tailPlan.id};\n`)
      await loginViaUi(page, SEEDED_ACCOUNTS.manager)
      await openDialogFor(page)
      await page.getByRole('spinbutton').fill('4')
      await page.getByLabel(/Lý do cộng bù/).fill(REASON)
      const response = page.waitForResponse((res) => /\/api\/memberships\/\d+\/adjust-days$/.test(res.url()) && res.request().method() === 'POST')
      await submitAdjustment(page)
      const dto = (await (await response).json()) as AdjustedDto
      expect(dto.id).toBe(queued.id)
      expect(dto.planId).toBe(tailPlan.id)
      const notice = page.getByText(/Đã cộng bù \+4 ngày vào/).first()
      await expect(notice).toBeVisible()
      await expect(notice).toContainText('gói cuối chuỗi (chờ hiệu lực)')
      await expect(notice).toContainText(`hạn mới ${displayDate(addDays(queued.end, 4))}`)
      await expect(notice).not.toContainText(activePlan.name)
      await expect(notice).not.toContainText(tailPlan.name)
    } finally {
      execOwnedSql(`UPDATE membership_plans SET is_on_sale = TRUE WHERE id = ${tailPlan.id};\n`)
    }
  })

  test('a plan name returned by the API is used as is (read-only: the adjustment answer is stubbed, nothing is written)', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [, queued] = original
    await page.route(/\/api\/memberships\/\d+\/adjust-days$/, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: queued.id, planId: 999_999, planName: 'Gói thử nghiệm DTO', status: 'PENDING_START', startDate: queued.start, endDate: addDays(queued.end, 6), price: 1, durationDays: 30 }),
    }))
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await page.getByRole('spinbutton').fill('6')
    await page.getByLabel(/Lý do cộng bù/).fill(REASON)
    await submitAdjustment(page)
    const notice = page.getByText(/Đã cộng bù \+6 ngày vào/).first()
    await expect(notice).toContainText('gói Gói thử nghiệm DTO (chờ hiệu lực)')
    await expect(notice).toContainText(`hạn mới ${displayDate(addDays(queued.end, 6))}`)
    expect(adjustments()).toEqual([])
  })
})

test.describe('SCMS-88 F07/F18: the purchase flows stay available next to the compensation dialog', () => {
  test('a receptionist with membership.sell still sees the plan sale on the counter and no compensation button without membership.adjust', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    await loginViaUi(page, SEEDED_ACCOUNTS.receptionist)
    await page.goto('/reception/counter')
    await page.getByLabel(/Tên, mã học viên/).fill(MAI)
    await page.getByRole('button', { name: 'Tra cứu' }).click()
    await page.getByRole('button', { name: new RegExp(MAI.replace('.', '\\.')) }).click()
    await expect(page.getByRole('button', { name: 'Check-in vào phòng' })).toBeVisible({ timeout: 10_000 })
    // membership.adjust is off by default for the receptionist: no button, and the API refuses too.
    await expect(page.getByRole('button', { name: 'Cộng bù ngày gói' })).toHaveCount(0)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.receptionist.email)
    const res = await request.post(`${E2E_API_BASE_URL}/api/memberships/${chain()[0].id}/adjust-days`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { addedDays: 1, reason: 'không được phép' },
    })
    expect(res.status()).toBe(403)
    // The plan sale (preview, QR/cash) is still offered: the plan list is rendered with its sell buttons.
    await expect(page.getByText(/Gói thành viên 1 Tháng/).first()).toBeVisible()
  })
})

/**
 * Review remediation (UC15/UC16): the screen never invents the end of the last membership. When the preview is missing,
 * failed, or contradicts the active membership, the dialog says so, keeps the compensation form usable and states which
 * membership receives the days. Read-only: the preview is answered with route.fulfill, nothing is submitted.
 */
test.describe('SCMS-88 F07/F18: an unavailable preview is reported honestly, never replaced by the active membership end', () => {
  const PREVIEW = '**/api/memberships/preview'

  async function expectHonestUnavailable(page: Page, activeEnd: string) {
    // The current membership is still shown with its own date...
    await expect(page.getByTestId('adjust-target-end')).toHaveText(displayDate(activeEnd))
    // ...but the chain end is unknown: no date, never the active end passed off as the end of the last membership.
    await expect(page.getByTestId('adjust-chain-end')).toHaveText('Chưa xác định được')
    await expect(page.getByTestId('adjust-new-end')).toHaveCount(0)
    await expect(page.getByTestId('adjust-target-new-end')).toHaveCount(0)
    // The server still decides the target: the dialog says so, and the form stays usable.
    await expect(page.getByTestId('adjust-target-note')).toContainText('gói cuối cùng của chuỗi')
    await expect(page.getByRole('dialog').getByRole('status').first()).toContainText('Chưa xác định được hạn gói cuối chuỗi')
    await page.getByRole('spinbutton').fill('7')
    await expect(page.getByRole('button', { name: 'Xem lại và xác nhận' })).toBeEnabled()
  }

  test('a failed preview request: no chain end, retry available, and a later success shows the real end of the queued membership', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const [active, queued] = chain()
    let failing = true
    const adjustPosts: string[] = []
    page.on('request', (req) => { if (req.url().includes('/adjust-days')) adjustPosts.push(req.url()) })
    await page.route(PREVIEW, async (route) => {
      if (failing) await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'INTERNAL_ERROR', message: 'preview down' }) })
      else await route.continue()
    })
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await expectHonestUnavailable(page, active.end)
    failing = false
    await page.getByRole('dialog').getByRole('button', { name: 'Thử lại' }).click()
    await expect(page.getByTestId('adjust-chain-end')).toHaveText(displayDate(queued.end))
    await expect(page.getByTestId('adjust-new-end')).toHaveCount(0)
    expect(adjustPosts).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('a preview that shows no chain (starts today) is not read as "the chain ends today"', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [active] = chain()
    await page.route(PREVIEW, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ startDate: vnToday(), endDate: addDays(vnToday(), 30), price: 1, totalRemainingDays: 30, exceeds180DayCap: false, maxRemainingDays: 180 }),
    }))
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await expectHonestUnavailable(page, active.end)
  })

  test('a preview that contradicts the active membership (chain ends before it) is treated as unavailable', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [active] = chain()
    await page.route(PREVIEW, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ startDate: active.end, endDate: addDays(active.end, 30), price: 1, totalRemainingDays: 30, exceeds180DayCap: false, maxRemainingDays: 180 }),
    }))
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await expectHonestUnavailable(page, active.end)
  })

  test('the cap note follows the configured limit returned by the preview, not a fixed 180', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const [, queued] = chain()
    await page.route(PREVIEW, (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ startDate: addDays(queued.end, 1), endDate: addDays(queued.end, 31), price: 1, totalRemainingDays: 60, exceeds180DayCap: false, maxRemainingDays: 60 }),
    }))
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await page.getByRole('spinbutton').fill('90')
    await expect(page.getByTestId('adjust-cap-note')).toHaveText('Vượt trần 60 ngày, cộng bù được phép.')
  })
})
