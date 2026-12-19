import { expect, test, type APIRequestContext } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { chooseOption, expectSelectedText, selectTrigger } from '../../helpers/base-ui-select.ts'
import { classFilterSelect } from '../../helpers/integration/coach-ui.ts'
import { datePickerTrigger, expectDateValue } from '../../helpers/date-picker.ts'

/**
 * Real-API tests (no route interception) for the Coach training-plan screen.
 * Requires the backend on :5012 seeded with docs/db/seed-dev.sql (class 1 is OPEN and owned by
 * coach.minh, member 5 is enrolled in class 1).
 */

const CLASS_ID = FX.classId
const ENROLLED_MEMBER_ID = FX.an.id
// The class filter lists class names. The finished class is the one the fixture resolves by this business name (fixtures/_identity.sql).
const FINISHED_CLASS_NAME = 'Cầu Lông Cơ Bản K00'
const MEMBER_FILTER = 'Lọc kế hoạch cá nhân theo học viên'

function apiToken(request: APIRequestContext, email: string): Promise<string> {
  return getApiToken(request, email)
}

interface PlanRow {
  id: number
  scope: string
  title: string
  effectiveDate: string
  effectiveTo: string
}

async function createPlan(
  request: APIRequestContext,
  token: string,
  body: Record<string, unknown>,
): Promise<PlanRow> {
  const res = await request.post(`${E2E_API_BASE_URL}/api/classes/${CLASS_ID}/training-plans`, {
    headers: { Authorization: `Bearer ${token}` },
    data: body,
  })
  expect(res.status()).toBe(201)
  return (await res.json()) as PlanRow
}

async function listPlans(request: APIRequestContext, token: string): Promise<PlanRow[]> {
  const res = await request.get(`${E2E_API_BASE_URL}/api/classes/${CLASS_ID}/training-plans`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  expect(res.ok()).toBeTruthy()
  return (await res.json()) as PlanRow[]
}

async function deletePlanQuietly(request: APIRequestContext, token: string, id: number) {
  await request.delete(`${E2E_API_BASE_URL}/api/training-plans/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
}

test.describe('C04 training plans — real API', () => {

  test('coach soft-deletes a plan through the confirm dialog and it stays gone after reload', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    const title = `E2E xoa ${Date.now()}`
    const plan = await createPlan(request, token, {
      scope: 'CLASS',
      title,
      content: 'Bài 1: Khởi động',
      effectiveDate: '2026-12-08',
      effectiveTo: '2026-12-10',
    })
    const pageErrors = trackPageErrors(page)

    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/plans')
      const card = page.getByRole('row').filter({ hasText: title })
      await expect(card).toBeVisible()
      await expect(card.getByRole('cell', { name: '08/12/2026', exact: true })).toBeVisible()
      await expect(card.getByRole('cell', { name: '10/12/2026', exact: true })).toBeVisible()

      await card.getByRole('button', { name: /^Xóa kế hoạch/ }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toContainText('không thể hoàn tác')
      // Cancel keeps the plan.
      await dialog.getByRole('button', { name: 'GIỮ LẠI' }).click()
      await expect(card).toBeVisible()

      await card.getByRole('button', { name: /^Xóa kế hoạch/ }).click()
      await page.getByRole('button', { name: 'XÓA KẾ HOẠCH' }).click()
      await expect(page.getByRole('row').filter({ hasText: title })).toHaveCount(0)

      await page.reload()
      await expect(page.getByRole('heading', { level: 1, name: 'Kế Hoạch Tập' })).toBeVisible()
      await expect(page.getByRole('row').filter({ hasText: title })).toHaveCount(0)
      expect((await listPlans(request, token)).some((p) => p.id === plan.id)).toBe(false)
      expect(pageErrors).toEqual([])
    } finally {
      await deletePlanQuietly(request, token, plan.id)
    }
  })

  test('scope tabs show counts, split class/individual sections, and creation defaults to the open tab', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    const memberTitle = `E2E ca nhan ${Date.now()}`
    const plan = await createPlan(request, token, {
      scope: 'MEMBER',
      memberId: ENROLLED_MEMBER_ID,
      title: memberTitle,
      content: 'Bài riêng',
      effectiveDate: '2026-12-08',
      effectiveTo: '2026-12-12',
    })

    try {
      const all = await listPlans(request, token)
      const classCount = all.filter((p) => p.scope === 'CLASS').length
      const memberCount = all.filter((p) => p.scope === 'MEMBER').length

      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/plans')
      await chooseOption(classFilterSelect(page), FX.className)

      const tabs = page.getByRole('tablist', { name: 'Lọc theo phạm vi kế hoạch' })
      await expect(tabs.getByRole('tab', { name: `Tất cả (${all.length})` })).toBeVisible()
      await expect(tabs.getByRole('tab', { name: `Cả lớp (${classCount})` })).toBeVisible()
      await expect(tabs.getByRole('tab', { name: `Cá nhân (${memberCount})` })).toBeVisible()
      await expect(page.getByRole('table', { name: 'Danh sách kế hoạch tập luyện' })).toBeVisible()
      await expect(page.getByRole('row').filter({ hasText: memberTitle }).getByText(/^Học viên:/)).toBeVisible()

      await tabs.getByRole('tab', { name: /^Cá nhân/ }).click()
      await expect(page.getByRole('row').filter({ hasText: memberTitle })).toBeVisible()

      await tabs.getByRole('tab', { name: /^Cả lớp/ }).click()
      await expect(page.getByRole('row').filter({ hasText: memberTitle })).toHaveCount(0)

      // Creation modal defaults to the scope of the open tab.
      await tabs.getByRole('tab', { name: /^Cá nhân/ }).click()
      await page.getByRole('button', { name: '+ TẠO KẾ HOẠCH MỚI' }).click()
      const dialog = page.getByRole('dialog', { name: 'Tạo kế hoạch tập luyện mới' })
      await expectSelectedText(selectTrigger(dialog, 'Phạm vi áp dụng'), 'Cá nhân học viên')
    } finally {
      await deletePlanQuietly(request, token, plan.id)
    }
  })

  // INTERCEPTED-RESPONSE test: the seed has a single enrolled member in class 1, so the
  // member filter cannot be exercised against real data. Only the plans GET is faked.
  test('member filter narrows individual plans (intercepted plans response)', async ({ page }) => {
    const base = {
      classId: CLASS_ID,
      currentVersionNo: 1,
      content: 'Nội dung',
      effectiveDate: '2026-12-08',
      effectiveTo: '2026-12-10',
      createdAt: '2026-12-07T01:00:00Z',
      updatedAt: '2026-12-07T01:00:00Z',
    }
    const fake = [
      { ...base, id: 9001, scope: 'CLASS', memberId: null, memberName: null, title: 'Chung A' },
      { ...base, id: 9002, scope: 'MEMBER', memberId: FX.an.id, memberName: 'Học viên Năm', title: 'Riêng Năm' },
      { ...base, id: 9003, scope: 'MEMBER', memberId: FX.linh.id, memberName: 'Học viên Sáu', title: 'Riêng Sáu' },
    ]
    await page.route(`**/api/classes/${CLASS_ID}/training-plans`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: fake }) : route.continue(),
    )
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/plans')
    await chooseOption(classFilterSelect(page), FX.className)

    await expect(page.getByRole('row').filter({ hasText: 'Riêng Năm' })).toBeVisible()
    await expect(page.getByRole('row').filter({ hasText: 'Riêng Sáu' })).toBeVisible()
    const tabs = page.getByRole('tablist', { name: 'Lọc theo phạm vi kế hoạch' })
    await expect(tabs.getByRole('tab', { name: 'Cá nhân (2)' })).toBeVisible()

    await chooseOption(selectTrigger(page, MEMBER_FILTER), 'Học viên Sáu')
    await expect(page.getByRole('row').filter({ hasText: 'Riêng Năm' })).toHaveCount(0)
    await expect(page.getByRole('row').filter({ hasText: 'Riêng Sáu' })).toBeVisible()
    await expect(tabs.getByRole('tab', { name: 'Cá nhân (1)' })).toBeVisible()
    // Class plans are not affected by the member filter.
    await expect(page.getByRole('row').filter({ hasText: 'Chung A' })).toBeVisible()
  })

  test('editing a plan preserves effectiveTo and untouched fields (no overwrite with class end date)', async ({
    page,
    request,
  }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    const title = `E2E giu han ${Date.now()}`
    const plan = await createPlan(request, token, {
      scope: 'CLASS',
      title,
      content: 'Nội dung gốc',
      effectiveDate: '2026-12-08',
      effectiveTo: '2026-12-11',
    })

    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/plans')
      const card = page.getByRole('row').filter({ hasText: title })
      await card.getByRole('button', { name: /chỉnh sửa/i }).click()
      const dialog = page.getByRole('dialog', { name: 'Chỉnh sửa kế hoạch tập luyện' })
      await expectDateValue(datePickerTrigger(dialog, 'Hiệu lực đến ngày (tùy chọn)'), '2026-12-11')
      await dialog.getByLabel('Nội dung kế hoạch tập luyện *').fill('Nội dung đã sửa')
      await dialog.getByRole('button', { name: /LƯU PHIÊN BẢN v2/ }).click()
      await expect(dialog).toHaveCount(0)

      const after = (await listPlans(request, token)).find((p) => p.id === plan.id)
      expect(after?.effectiveTo).toBe('2026-12-11')
      expect(after?.effectiveDate).toBe('2026-12-08')
      const row = page.getByRole('row').filter({ hasText: title })
      await expect(row.getByRole('cell', { name: '08/12/2026', exact: true })).toBeVisible()
      await expect(row.getByRole('cell', { name: '11/12/2026', exact: true })).toBeVisible()
    } finally {
      await deletePlanQuietly(request, token, plan.id)
    }
  })

  test('manager sees plans read-only: no create, edit or delete controls, and API rejects delete', async ({
    page,
    request,
  }) => {
    const coachToken = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    const title = `E2E manager ${Date.now()}`
    const plan = await createPlan(request, coachToken, {
      scope: 'CLASS',
      title,
      content: 'Chỉ đọc',
      effectiveDate: '2026-12-08',
      effectiveTo: '2026-12-09',
    })

    try {
      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await page.goto('/coach/plans')
      const card = page.getByRole('row').filter({ hasText: title })
      await expect(card).toBeVisible()
      await expect(card.getByRole('button', { name: /^Xóa kế hoạch/ })).toHaveCount(0)
      await expect(card.getByRole('button', { name: /chỉnh sửa/i })).toHaveCount(0)
      await expect(page.getByRole('button', { name: /TẠO KẾ HOẠCH/ })).toHaveCount(0)

      const managerToken = await apiToken(request, SEEDED_ACCOUNTS.manager.email)
      const res = await request.delete(`${E2E_API_BASE_URL}/api/training-plans/${plan.id}`, {
        headers: { Authorization: `Bearer ${managerToken}` },
      })
      expect(res.status()).toBe(403)
    } finally {
      await deletePlanQuietly(request, coachToken, plan.id)
    }
  })

  // M6. INTERCEPTED delay (data is real): the slow answer of a class the coach already left must not win.
  test('rapid class switching: a late answer for the previous class never replaces the current list (intercepted delay)', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.route(`**/api/classes/${FX.classId}/training-plans`, async (route) => {
      if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 1500))
      await route.continue()
    })
    await page.goto('/coach/plans')
    const classSelect = classFilterSelect(page)
    await expect(page.getByRole('tablist', { name: 'Lọc theo phạm vi kế hoạch' })).toBeVisible()
    await chooseOption(classSelect, FX.className) // slow request for the fixture class starts
    await chooseOption(classSelect, FINISHED_CLASS_NAME) // finished class without plans answers immediately
    await expect(page.getByText('Chưa có kế hoạch nào khớp bộ lọc hiện tại.').or(page.getByText('Chưa có kế hoạch tập luyện nào cho lớp này.'))).toBeVisible()
    await page.waitForTimeout(2200)
    // Class 1's plans arrived late and were dropped.
    await expect(page.getByRole('button', { name: /^Chi tiết kế hoạch/ })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: 'Tất cả (0)' })).toBeVisible()
  })

  // INTERCEPTED: faked plans response; checks that the member filter does not leak across classes.
  test('the member filter is reset when the class changes', async ({ page }) => {
    const base = { classId: FX.classId, currentVersionNo: 1, content: 'Nội dung', effectiveDate: '2026-12-08', effectiveTo: '2026-12-10', createdAt: '2026-12-07T01:00:00Z', updatedAt: '2026-12-07T01:00:00Z' }
    const fake = [
      { ...base, id: 9101, scope: 'MEMBER', memberId: FX.an.id, memberName: 'Học viên Năm', title: 'Riêng Năm' },
      { ...base, id: 9102, scope: 'MEMBER', memberId: FX.linh.id, memberName: 'Học viên Sáu', title: 'Riêng Sáu' },
    ]
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.route(`**/api/classes/${FX.classId}/training-plans`, (route) => (route.request().method() === 'GET' ? route.fulfill({ json: fake }) : route.continue()))
    await page.goto('/coach/plans')
    const classSelect = classFilterSelect(page)
    await chooseOption(classSelect, FX.className)
    await chooseOption(selectTrigger(page, MEMBER_FILTER), 'Học viên Sáu')
    await expect(page.getByRole('row').filter({ hasText: 'Riêng Năm' })).toHaveCount(0)
    await chooseOption(classSelect, FINISHED_CLASS_NAME)
    await chooseOption(classSelect, FX.className)
    // The member filter is back on its first option (all members).
    await expectSelectedText(selectTrigger(page, MEMBER_FILTER), /^Tất cả/)
    await expect(page.getByRole('row').filter({ hasText: 'Riêng Năm' })).toBeVisible()
  })

  test('creating an individual plan shows the member’s goal and injury notes from the roster, plus character counters', async ({ page, request }) => {
    const token = await apiToken(request, SEEDED_ACCOUNTS.coach.email)
    const classRes = await request.get(`${E2E_API_BASE_URL}/api/classes/${CLASS_ID}`, { headers: { Authorization: `Bearer ${token}` } })
    const roster = ((await classRes.json()) as { roster: Array<{ memberId: number; trainingGoal?: string | null; injuryNote?: string | null }> }).roster
    const member = roster.find((r) => r.memberId === ENROLLED_MEMBER_ID)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/plans')
    await chooseOption(classFilterSelect(page), FX.className)
    await page.getByRole('tab', { name: /^Cá nhân/ }).click()
    await page.getByRole('button', { name: '+ TẠO KẾ HOẠCH MỚI' }).click()
    const dialog = page.getByRole('dialog', { name: 'Tạo kế hoạch tập luyện mới' })
    const context = dialog.getByTestId('plan-member-context')
    await expect(context).toContainText(member?.trainingGoal?.trim() || 'Chưa cập nhật mục tiêu')
    await expect(context).toContainText(member?.injuryNote?.trim() || 'Không ghi nhận')
    await expect(dialog.getByText('(0/150)')).toBeVisible()
    await expect(dialog.getByText(/\(\d+\/10000\)/)).toBeVisible()
    await dialog.getByLabel(/^Tiêu đề giáo án/).fill('abc')
    await expect(dialog.getByText('(3/150)')).toBeVisible()
  })

  // INTERCEPTED failures: error states with retry.
  test('a failed class list or plan list shows an error with a working retry (intercepted failures)', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    let failPlans = true
    await page.route(`**/api/classes/${FX.classId}/training-plans`, (route) => {
      if (route.request().method() === 'GET' && failPlans) return route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Danh sách kế hoạch lỗi.' } })
      return route.continue()
    })
    await page.goto('/coach/plans')
    await chooseOption(classFilterSelect(page), FX.className)
    const alert = page.getByRole('alert').filter({ hasText: 'Danh sách kế hoạch lỗi.' })
    await expect(alert).toBeVisible()
    // The class selection above starts its own request: let every request that is still in flight finish (and fail)
    // before the fault is switched off, otherwise that late request succeeds and removes the alert by itself.
    await page.waitForLoadState('networkidle')
    failPlans = false
    await alert.getByRole('button', { name: 'THỬ LẠI' }).click()
    await expect(page.getByRole('button', { name: /^Chi tiết kế hoạch/ }).first()).toBeVisible()

    let failClasses = true
    await page.route(/\/api\/classes\?/, (route) => (failClasses ? route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Danh sách lớp lỗi.' } }) : route.continue()))
    await page.reload()
    const classAlert = page.getByRole('alert').filter({ hasText: 'Danh sách lớp lỗi.' })
    await expect(classAlert).toBeVisible()
    await page.waitForLoadState('networkidle')
    failClasses = false
    await classAlert.getByRole('button', { name: 'THỬ LẠI' }).click()
    await expect(classAlert).toHaveCount(0)
  })
})
