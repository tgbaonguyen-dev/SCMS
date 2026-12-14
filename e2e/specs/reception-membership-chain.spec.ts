import { expect, test, type Page } from '@playwright/test'
import { E2E_API_BASE_URL, getApiToken, isBackendReady, loginViaUi, SEEDED_ACCOUNTS, trackPageErrors } from '../helpers/auth.ts'
import { displayDate } from '../helpers/date-math.ts'
import { execOwnedSql, runGuardedSql } from '../helpers/integration/db.ts'
import { addDays, vnToday } from '../helpers/vn-date.ts'
import { installWriteGuard } from '../helpers/write-guard.ts'

// Adjusts the seeded membership chain of one member and restores it: runs only on the disposable stack of e2e/runner.mjs.
installWriteGuard()

/**
 * SCMS-88 F07/F18 (UC15, UC16): the compensation dialog works on the whole membership chain.
 * Member Mai is seeded with an ACTIVE 1-month membership followed by a PENDING_START 3-month renewal, so the last
 * membership of the chain is NOT the active one. The test reads the chain from the owned database and never assumes a
 * date or an order.
 */
const MAI = 'member.mai@kinetra.local'
const REASON = 'Bù ngày do bảo trì phòng tập'

interface ChainRow { id: number; status: string; start: string; end: string }

function chain(): ChainRow[] {
  const out = runGuardedSql(`\\pset tuples_only on
\\pset format unaligned
SELECT m.id, m.status, to_char(m.start_date, 'YYYY-MM-DD'), to_char(m.end_date, 'YYYY-MM-DD')
FROM memberships m JOIN users u ON u.id = m.member_id
WHERE u.email = '${MAI}' AND m.status IN ('ACTIVE', 'PENDING_START') ORDER BY m.start_date, m.id;
`)
  return out.trim().split('\n').filter(Boolean).map((line) => {
    const [id, status, start, end] = line.split('|')
    return { id: Number(id), status, start, end }
  })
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

test.describe('SCMS-88 F07/F18: membership compensation works on the last membership of the chain', () => {
  let original: ChainRow[] = []

  test.beforeAll(() => {
    original = chain()
    expect(original.map((row) => row.status), 'the dev seed gives Mai an active membership and a queued renewal').toEqual(['ACTIVE', 'PENDING_START'])
  })

  test.afterAll(() => {
    // Put the chain back (the audit log is append-only and stays) and drop the adjustments this spec created.
    execOwnedSql(`DELETE FROM membership_adjustments WHERE reason = '${REASON}';\n`)
    for (const row of original) {
      execOwnedSql(`UPDATE memberships SET start_date = DATE '${row.start}', end_date = DATE '${row.end}' WHERE id = ${row.id};\n`)
    }
  })

  test('the dialog shows the active end and the end of the last (queued) membership, and validates the reason as 5-500 characters', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const [active, queued] = original
    expect(queued.end > active.end).toBe(true)
    const adjustPosts: string[] = []
    page.on('request', (req) => {
      if (/\/api\/memberships\/\d+\/adjust-days$/.test(req.url()) && req.method() === 'POST') adjustPosts.push(req.postData() ?? '')
    })

    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    const summary = page.getByTestId('adjust-chain-summary')
    await expect(summary).toContainText('Gói đang hiệu lực hết hạn')
    await expect(summary).toContainText(displayDate(active.end))
    await expect(summary).toContainText('Gói chờ hiệu lực cuối chuỗi hết hạn')
    // The end of the chain comes from the queued renewal, not from the first active membership.
    await expect(page.getByTestId('adjust-chain-end')).toHaveText(displayDate(queued.end))

    const days = page.getByRole('spinbutton')
    await days.fill('7')
    await expect(page.getByTestId('adjust-new-end')).toHaveText(displayDate(addDays(queued.end, 7)))
    await expect(page.getByTestId('adjust-cap-note')).toHaveCount(0)
    // 90 more days push the chain past the 180-day purchase cap: allowed, and said so.
    await days.fill('90')
    const remaining = Math.round((Date.parse(`${addDays(queued.end, 90)}T00:00:00Z`) - Date.parse(`${vnToday()}T00:00:00Z`)) / 86_400_000) + 1
    expect(remaining).toBeGreaterThan(180)
    await expect(page.getByTestId('adjust-cap-note')).toHaveText('Vượt trần 180 ngày, cộng bù được phép.')
    await days.fill('7')

    const reason = page.getByLabel(/Lý do cộng bù/)
    await expect(reason).toHaveAttribute('maxlength', '500')
    const submit = page.getByRole('button', { name: 'Xác nhận cộng bù' })
    // 4 characters: refused by the form before any request.
    await reason.fill('abcd')
    await submit.click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Vui lòng nhập lý do (5–500 ký tự)')
    // The field stops at 500 characters, so a longer reason can never be typed.
    await reason.fill('x'.repeat(501))
    expect((await reason.inputValue()).length).toBeLessThanOrEqual(500)
    await expect(page.getByText(/Lý do cộng bù \* \(\d+\/500\)/)).toBeVisible()
    // Blank (spaces only) is no reason.
    await reason.fill('     ')
    await submit.click()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Vui lòng nhập lý do (5–500 ký tự)')
    expect(adjustPosts, 'no invalid reason reaches the API').toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('a valid compensation sends { addedDays, reason }, moves the whole chain and refreshes the screen', async ({ page, request }) => {
    test.skip(!(await isBackendReady(request)), 'Backend API is not running')
    const pageErrors = trackPageErrors(page)
    const [active, queued] = original
    let body: unknown
    page.on('request', (req) => {
      if (/\/api\/memberships\/\d+\/adjust-days$/.test(req.url()) && req.method() === 'POST') body = req.postDataJSON()
    })
    await loginViaUi(page, SEEDED_ACCOUNTS.manager)
    await openDialogFor(page)
    await page.getByRole('spinbutton').fill('7')
    await page.getByLabel(/Lý do cộng bù/).fill(REASON)
    const response = page.waitForResponse((res) => /\/api\/memberships\/\d+\/adjust-days$/.test(res.url()) && res.request().method() === 'POST')
    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    expect((await response).status()).toBe(200)
    expect(body).toEqual({ addedDays: 7, reason: REASON })
    await expect(page.getByText(/Đã cộng bù \+7 ngày/).first()).toBeVisible()

    // Server semantics (read-only report, see the decision log): the targeted active membership and every queued one move by the same days.
    const after = chain()
    expect(after.map((row) => row.id)).toEqual(original.map((row) => row.id))
    expect(after[0].end).toBe(addDays(active.end, 7))
    expect(after[1].start).toBe(addDays(queued.start, 7))
    expect(after[1].end).toBe(addDays(queued.end, 7))
    expect(pageErrors).toEqual([])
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
    // The targeted (active) membership is still shown with its own date...
    await expect(page.getByTestId('adjust-target-end')).toHaveText(displayDate(activeEnd))
    // ...but the chain end is unknown: no date, no projected chain end, never the active end passed off as the last end.
    await expect(page.getByTestId('adjust-chain-end')).toHaveText('Chưa xác định được')
    await expect(page.getByTestId('adjust-new-end')).toHaveCount(0)
    // The note says which membership the days go to and that the last membership cannot be chosen.
    await expect(page.getByTestId('adjust-target-note')).toContainText('gói đang hiệu lực')
    await expect(page.getByTestId('adjust-target-note')).toContainText('chưa cho chọn riêng gói cuối chuỗi')
    // The projection of the targeted membership is still possible and labelled as such.
    await page.getByRole('spinbutton').fill('7')
    await expect(page.getByTestId('adjust-target-new-end')).toHaveText(displayDate(addDays(activeEnd, 7)))
    await expect(page.getByRole('button', { name: 'Xác nhận cộng bù' })).toBeEnabled()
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
    await expect(page.getByTestId('adjust-new-end')).toHaveText(displayDate(addDays(queued.end, 7)))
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
