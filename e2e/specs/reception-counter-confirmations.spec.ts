import { expect, test, type Page } from '@playwright/test'
import { displayDate } from '../helpers/date-math.ts'
import { installApiMock, seedSession } from '../helpers/mock-backend.ts'
import { addDays, vnToday } from '../helpers/vn-date.ts'

// Mocked and backend-independent: members, memberships, check-ins and compensation are answered here, and every write is
// counted, never sent. The date arithmetic uses the Vietnam calendar like the application does.

const MEMBER_ID = 501
const EMAIL = 'member.an@kinetra.local'
const CHECK_IN = /^\/api\/check-ins$/
const ADJUST = /^\/api\/memberships\/\d+\/adjust-days$/
const DUPLICATE_MESSAGE = 'Thành viên đã được ghi nhận lượt vào gần đây lúc 09:15 (trong vòng 30 phút). Xác nhận nếu vẫn muốn ghi thêm.'

const FULL = ['member.view', 'member.register', 'checkin.create', 'membership.adjust', 'membership.sell']
const ADJUST_ONLY = ['member.view', 'member.register', 'membership.adjust']

interface DeskState {
  /** What GET /api/members/501 says now; the specs change it between the review and the confirmation. */
  detail: { currentMembershipId: number | null; membershipStatus: string; membershipEndDate: string }
  /** End of the last membership of the chain; the preview reports start = chainEnd + 1. */
  chainEnd: string
}

async function openDesk(page: Page, permissions: string[], overrides: Partial<DeskState> = {}) {
  const today = vnToday()
  const state: DeskState = {
    detail: { currentMembershipId: 11, membershipStatus: 'ACTIVE', membershipEndDate: addDays(today, 20) },
    chainEnd: addDays(today, 110),
    ...overrides,
  }
  const api = await installApiMock(page)
  await seedSession(page, { role: 'Receptionist', permissions })
  await page.route('**/api/members?**', (route) => route.fulfill({
    json: { items: [{ id: MEMBER_ID, fullName: 'Nguyễn Văn An', email: EMAIL, memberCode: 'HV00001', status: 'ACTIVE', membershipStatus: 'ACTIVE' }], totalCount: 1, page: 1, pageSize: 20 },
  }))
  await page.route(`**/api/members/${MEMBER_ID}`, (route) => route.fulfill({
    json: {
      id: MEMBER_ID, memberCode: 'HV00001', email: EMAIL, fullName: 'Nguyễn Văn An', status: 'ACTIVE',
      dateOfBirth: '1995-03-02', gender: 'Male', hasHealthFlag: false, aiConsent: false,
      activeClassCount: 0, activeClasses: [], ...state.detail,
    },
  }))
  await page.route('**/api/check-ins?**', (route) => route.fulfill({ json: { items: [], totalCount: 0, page: 1, pageSize: 20 } }))
  await page.route('**/api/public/membership-plans', (route) => route.fulfill({
    json: [{ id: 2, name: 'Gói 3 tháng', durationDays: 90, price: 1_200_000, isActive: true }],
  }))
  await page.route('**/api/memberships/preview', (route) => route.fulfill({
    json: { startDate: addDays(state.chainEnd, 1), endDate: addDays(state.chainEnd, 91), price: 1_200_000, totalRemainingDays: 110, exceeds180DayCap: false, maxRemainingDays: 180 },
  }))
  await page.goto('/reception/counter')
  await page.getByLabel(/Tên, mã học viên/).fill(EMAIL)
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await page.getByRole('button', { name: new RegExp(EMAIL.replace('.', '\\.')) }).click()
  return { api, state, today }
}

test.describe('R01 duplicate check-in', () => {
  test('a first check-in is one plain request without force', async ({ page }) => {
    const { api } = await openDesk(page, FULL)
    await page.route('**/api/check-ins', (route) => route.request().method() === 'POST'
      ? route.fulfill({ status: 201, json: { checkInId: 9001, memberId: MEMBER_ID, memberName: 'Nguyễn Văn An', checkedInAt: new Date().toISOString() } })
      : route.fallback())
    await page.getByRole('button', { name: 'Check-in vào phòng' }).click()
    await expect.poll(() => api.writesTo(CHECK_IN).length).toBe(1)
    expect(api.writesTo(CHECK_IN)[0].body).toEqual({ memberId: MEMBER_ID })
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('a duplicate asks first: going back adds nothing, confirming sends one forced request', async ({ page }) => {
    const { api } = await openDesk(page, FULL)
    // The server answers a plain repeat with the duplicate conflict and only a forced request with the new check-in.
    await page.route('**/api/check-ins', (route) => {
      if (route.request().method() !== 'POST') return route.fallback()
      const forced = (route.request().postDataJSON() as { force?: boolean }).force === true
      return forced
        ? route.fulfill({ status: 201, json: { checkInId: 9002, memberId: MEMBER_ID, memberName: 'Nguyễn Văn An', checkedInAt: new Date().toISOString() } })
        : route.fulfill({ status: 409, json: { code: 'CONFLICT', message: DUPLICATE_MESSAGE } })
    })
    await page.getByRole('button', { name: 'Check-in vào phòng' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText('Học viên vừa check-in')
    await expect(dialog).toContainText(DUPLICATE_MESSAGE)
    expect(api.writesTo(CHECK_IN)).toHaveLength(1)

    await dialog.getByRole('button', { name: 'QUAY LẠI' }).click()
    await expect(dialog).toHaveCount(0)
    expect(api.writesTo(CHECK_IN)).toHaveLength(1)

    await page.getByRole('button', { name: 'Check-in vào phòng' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'GHI NHẬN THÊM' }).click()
    await expect.poll(() => api.writesTo(CHECK_IN).length).toBe(3)
    // The first two requests were plain; only the confirmed one carries force.
    expect(api.writesTo(CHECK_IN).map((write) => write.body)).toEqual([
      { memberId: MEMBER_ID }, { memberId: MEMBER_ID }, { memberId: MEMBER_ID, force: true },
    ])
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('another 409 is an ordinary error: no dialog, no force', async ({ page }) => {
    const { api } = await openDesk(page, FULL)
    await page.route('**/api/check-ins', (route) => route.request().method() === 'POST'
      ? route.fulfill({ status: 409, json: { code: 'CONCURRENCY_CONFLICT', message: 'Dữ liệu vừa được thay đổi, vui lòng thử lại.' } })
      : route.fallback())
    await page.getByRole('button', { name: 'Check-in vào phòng' }).click()
    await expect(page.getByText('Dữ liệu vừa được thay đổi, vui lòng thử lại.')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(api.writesTo(CHECK_IN)).toHaveLength(1)
    expect(api.writesTo(CHECK_IN)[0].body).toEqual({ memberId: MEMBER_ID })
  })

  test('a CONFLICT with a different message is not treated as a duplicate', async ({ page }) => {
    const { api } = await openDesk(page, FULL)
    await page.route('**/api/check-ins', (route) => route.request().method() === 'POST'
      ? route.fulfill({ status: 409, json: { code: 'CONFLICT', message: 'Tài khoản đang bị khóa.' } })
      : route.fallback())
    await page.getByRole('button', { name: 'Check-in vào phòng' }).click()
    await expect(page.getByText('Tài khoản đang bị khóa.')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(api.writesTo(CHECK_IN)).toHaveLength(1)
  })
})

async function fillAdjust(page: Page, days: string, reason: string) {
  await page.getByRole('button', { name: 'Cộng bù ngày gói' }).click()
  await expect(page.getByRole('heading', { name: 'Cộng bù ngày gói thành viên' })).toBeVisible()
  await page.getByLabel(/Số ngày cộng bù/).fill(days)
  await page.getByLabel(/Lý do cộng bù/).fill(reason)
}

const adjustedMembership = (endDate: string) => ({ id: 12, planId: 2, planName: 'Gói 3 tháng', status: 'PENDING_START', startDate: '2027-01-01', endDate })

test.describe('R01 membership compensation confirmation', () => {
  test('a queued package: the confirmation shows the chain end, the projected end, the days and the reason; cancelling writes nothing', async ({ page }) => {
    const { api, state, today } = await openDesk(page, FULL)
    await fillAdjust(page, '7', 'Bù ngày do bảo trì phòng tập')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    const confirm = page.getByTestId('adjust-confirm')
    await expect(confirm).toBeVisible()
    // The current membership ends in 20 days, but the queued one ends 110 days out: the chain end is the last one.
    await expect(page.getByTestId('adjust-confirm-membership-end')).toHaveText(displayDate(addDays(today, 20)))
    await expect(page.getByTestId('adjust-confirm-current-end')).toHaveText(displayDate(state.chainEnd))
    await expect(page.getByTestId('adjust-confirm-days')).toHaveText('+7 ngày')
    await expect(page.getByTestId('adjust-confirm-projected-end')).toHaveText(displayDate(addDays(state.chainEnd, 7)))
    await expect(page.getByTestId('adjust-confirm-reason')).toHaveText('Bù ngày do bảo trì phòng tập')
    await expect(page.getByTestId('adjust-confirm-no-preview')).toHaveCount(0)
    expect(api.writes).toHaveLength(0)

    await page.getByRole('button', { name: 'Quay lại chỉnh sửa' }).click()
    await expect(page.getByLabel(/Số ngày cộng bù/)).toHaveValue('7')
    expect(api.writes).toHaveLength(0)
  })

  test('the purchase cap does not limit the compensation', async ({ page }) => {
    const { api, state } = await openDesk(page, FULL)
    // 110 remaining days + 90 compensated days is over the 180 cap, which only limits purchases.
    await fillAdjust(page, '90', 'Bù ngày do trung tâm đóng cửa')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    await expect(page.getByTestId('adjust-confirm-projected-end')).toHaveText(displayDate(addDays(state.chainEnd, 90)))
    await page.route('**/api/memberships/11/adjust-days', (route) => route.fulfill({ json: adjustedMembership(addDays(state.chainEnd, 90)) }))
    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    await expect.poll(() => api.writesTo(ADJUST).length).toBe(1)
    expect(api.writesTo(ADJUST)[0].body).toEqual({ addedDays: 90, reason: 'Bù ngày do trung tâm đóng cửa' })
  })

  test('confirming sends exactly one adjustment to the current membership', async ({ page }) => {
    const { api, state } = await openDesk(page, FULL)
    await page.route('**/api/memberships/11/adjust-days', (route) => route.fulfill({ json: adjustedMembership(addDays(state.chainEnd, 7)) }))
    await fillAdjust(page, '7', 'Bù ngày do bảo trì phòng tập')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    await expect.poll(() => api.writesTo(ADJUST).length).toBe(1)
    expect(api.writes).toHaveLength(1)
    expect(api.writes[0]).toMatchObject({ method: 'POST', path: '/api/memberships/11/adjust-days', body: { addedDays: 7, reason: 'Bù ngày do bảo trì phòng tập' } })
  })

  test('a package that changed after the review writes nothing, shows the new dates, and needs a second confirmation', async ({ page }) => {
    const { api, state } = await openDesk(page, FULL)
    await page.route('**/api/memberships/11/adjust-days', (route) => route.fulfill({ json: adjustedMembership(addDays(state.chainEnd, 12)) }))
    await fillAdjust(page, '7', 'Bù ngày do bảo trì phòng tập')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    await expect(page.getByTestId('adjust-confirm-current-end')).toHaveText(displayDate(state.chainEnd))

    // Another desk added days to the chain in the meantime.
    state.chainEnd = addDays(state.chainEnd, 5)
    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    await expect(page.getByTestId('adjust-stale-warning')).toBeVisible()
    await expect(page.getByTestId('adjust-confirm-current-end')).toHaveText(displayDate(state.chainEnd))
    await expect(page.getByTestId('adjust-confirm-projected-end')).toHaveText(displayDate(addDays(state.chainEnd, 7)))
    expect(api.writes).toHaveLength(0)

    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    await expect.poll(() => api.writesTo(ADJUST).length).toBe(1)
    expect(api.writes).toHaveLength(1)
  })

  test('a package that expired after the review blocks the write', async ({ page }) => {
    const { api, state } = await openDesk(page, FULL)
    await fillAdjust(page, '7', 'Bù ngày do bảo trì phòng tập')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    await expect(page.getByTestId('adjust-confirm')).toBeVisible()
    state.detail = { currentMembershipId: 11, membershipStatus: 'EXPIRED', membershipEndDate: addDays(vnToday(), -1) }
    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    await expect(page.getByText(/không còn cộng bù được/)).toBeVisible()
    await expect(page.getByTestId('adjust-confirm')).toHaveCount(0)
    expect(api.writes).toHaveLength(0)
  })

  test('an ambiguous compensation result cannot immediately send the same adjustment again', async ({ page }) => {
    const { api } = await openDesk(page, ADJUST_ONLY)
    await page.route('**/api/memberships/11/adjust-days', (route) => route.fulfill({ status: 502 }))
    await fillAdjust(page, '7', 'Bù ngày do bảo trì phòng tập')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    const confirm = page.getByRole('button', { name: 'Xác nhận cộng bù' })
    await confirm.click()
    await expect(page.getByText(/Chưa xác nhận được kết quả cộng bù/)).toBeVisible()
    await confirm.click()
    expect(api.writesTo(ADJUST)).toHaveLength(1)
  })

  test('adjustment-only staff get no invented preview: no preview request, an honest notice, and one write on confirm', async ({ page }) => {
    const { api, state } = await openDesk(page, ADJUST_ONLY)
    await page.route('**/api/memberships/11/adjust-days', (route) => route.fulfill({ json: adjustedMembership(addDays(state.chainEnd, 7)) }))
    await fillAdjust(page, '7', 'Bù ngày do bảo trì phòng tập')
    await page.getByRole('button', { name: 'Xem lại và xác nhận' }).click()
    await expect(page.getByTestId('adjust-confirm')).toBeVisible()
    await expect(page.getByTestId('adjust-confirm-projected-end')).toHaveText('Không thể tính trước')
    await expect(page.getByTestId('adjust-confirm-current-end')).toHaveText('Chưa xác định được')
    await expect(page.getByTestId('adjust-confirm-no-preview')).toContainText('không có quyền xem trước gói')
    await expect(page.getByTestId('adjust-confirm-membership-end')).toBeVisible()
    expect(api.requested.filter((entry) => entry.includes('/api/memberships/preview'))).toHaveLength(0)
    expect(api.writes).toHaveLength(0)

    await page.getByRole('button', { name: 'Xác nhận cộng bù' }).click()
    await expect.poll(() => api.writesTo(ADJUST).length).toBe(1)
    expect(api.writes).toHaveLength(1)
  })
})
