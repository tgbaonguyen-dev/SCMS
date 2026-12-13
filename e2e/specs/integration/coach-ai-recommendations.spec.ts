import { expect, test, type APIRequestContext } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'
import { createClassPlan, createRecommendation, getPlan, removePlan } from '../../helpers/integration/ai.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { chooseOption, selectTrigger } from '../../helpers/base-ui-select.ts'
import { aiClassOption, aiMemberOption, aiTargetPlanSelect, classFilterOption, classFilterSelect, targetPlanOption } from '../../helpers/integration/coach-ui.ts'

/**
 * Real-API tests for C05. The backend's AI provider is the built-in mock fallback, so
 * recommendations complete immediately. Requires seed-dev.sql (member 5 consented, member 6 not)
 * and class 1 owned by coach.minh.
 */


function coachToken(request: APIRequestContext): Promise<string> {
  return getApiToken(request, SEEDED_ACCOUNTS.coach.email)
}

async function createAndApplyRecommendation(request: APIRequestContext, token: string) {
  const headers = { Authorization: `Bearer ${token}` }
  const created = await request.post(`${E2E_API_BASE_URL}/api/ai/recommendations`, {
    headers,
    data: { classId: FX.classId },
  })
  expect(
    created.status(),
    'AI daily quota / rate limit reached for coach.minh: use a fresh disposable database (limit is per day)',
  ).not.toBe(429)
  expect(created.status()).toBe(202)
  const rec = (await created.json()) as { id: number; status: string }
  expect(rec.status).toBe('DONE')

  const applied = await request.post(`${E2E_API_BASE_URL}/api/ai/recommendations/${rec.id}/apply`, {
    headers,
    data: {
      selectedExercises: [
        { name: 'Bài thử E2E', setsReps: '3 hiệp', difficulty: 'Dễ', notes: 'Ghi chú', sourceReference: '' },
      ],
      title: `E2E AI ${Date.now()}`,
      effectiveDate: '2026-12-08',
      effectiveTo: '2026-12-10',
    },
  })
  expect(applied.ok()).toBeTruthy()
  const plan = (await applied.json()) as { id: number }
  return { recommendationId: rec.id, planId: plan.id }
}


/** Opens the newest recommendation of class 1 from the history tab and returns the apply controls. */
async function openNewestRecommendation(page: import('@playwright/test').Page) {
  await page.goto('/coach/ai-recommendations')
  await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
  await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).first().click()
  const target = aiTargetPlanSelect(page)
  await expect(target).toBeVisible()
  return {
    target,
    apply: page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ }),
  }
}

/** Presses the save button; when the replace-confirmation appears, confirms it with a second press. */
async function applyWithConfirmation(apply: import('@playwright/test').Locator, page: import('@playwright/test').Page) {
  await apply.click()
  const warning = page.getByTestId('ai-replace-warning')
  if (await warning.isVisible().catch(() => false)) await apply.click()
}

test.describe('C05 AI recommendations — real API', () => {
  // AI creation is rate limited per minute by the backend; tests wait for it instead of skipping.
  test.describe.configure({ timeout: 200_000 })

  test('history shows the applied plan from server metadata after a hard reload, and flags a deleted plan', async ({
    page,
    request,
  }) => {
    const token = await coachToken(request)
    const { planId } = await createAndApplyRecommendation(request, token)
    const pageErrors = trackPageErrors(page)

    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/ai-recommendations')
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      const badge = page.getByTestId('ai-applied-badge').filter({ hasText: `#${planId}` })
      await expect(badge).toBeVisible()
      await expect(badge).toContainText('Đã áp dụng vào kế hoạch')
      await expect(badge).toContainText('/2026')
      await expect(badge).not.toContainText('đã bị xóa')

      // The plan is soft-deleted afterwards: the history must say so instead of linking to nothing.
      const del = await request.delete(`${E2E_API_BASE_URL}/api/training-plans/${planId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      expect(del.status()).toBe(204)
      await page.reload()
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      await expect(
        page.getByTestId('ai-applied-badge').filter({ hasText: `#${planId}` }),
      ).toContainText('kế hoạch đã bị xóa')
      expect(pageErrors).toEqual([])
    } finally {
      await request.delete(`${E2E_API_BASE_URL}/api/training-plans/${planId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    }
  })

  test('class filter in history is applied by the server and keeps working after a refetch', async ({
    page,
  }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()

    const requests: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/api/ai/recommendations?')) requests.push(req.url())
    })
    await chooseOption(classFilterSelect(page), classFilterOption(FX.className))
    await expect.poll(() => requests.some((u) => u.includes(`classId=${FX.classId}`))).toBe(true)
  })

  test('a member without AI consent blocks the request with an explanation', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await chooseOption(selectTrigger(page, 'Lớp phụ trách'), aiClassOption(FX.className))
    await page.getByRole('button', { name: /Một học viên/ }).click()
    await chooseOption(selectTrigger(page, 'Chọn học viên trong lớp'), aiMemberOption(FX.linh.name))
    await expect(page.getByTestId('ai-consent-block')).toContainText('chưa đồng ý dùng AI')
    await expect(page.getByRole('button', { name: /GỬI YÊU CẦU GỢI Ý AI/ })).toBeDisabled()
  })

  // H1. Real API: the stored plan interval must survive an AI application (reviewer scenario 10-14/12).
  test('applying AI to an existing plan keeps its exact effective dates and shows them (persisted after reload)', async ({
    page,
    request,
  }) => {
    const token = await coachToken(request)
    const plan = await createClassPlan(request, token, `E2E ai dates ${Date.now()}`, '2026-12-10', '2026-12-14')
    await createRecommendation(request, token)
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      const { target, apply } = await openNewestRecommendation(page)
      await chooseOption(target, targetPlanOption(plan.title))
      await applyWithConfirmation(apply, page)
      await expect(page.getByText(/Đã đưa vào kế hoạch tập \(v2\)/).first()).toBeVisible()

      // Persisted state (primary evidence): the interval is unchanged, the content/version changed.
      const stored = await getPlan(request, token, plan.id)
      expect(stored?.effectiveDate).toBe('2026-12-10')
      expect(stored?.effectiveTo).toBe('2026-12-14')
      expect(stored?.currentVersionNo).toBe(2)
      expect(stored?.content).not.toBe('Nội dung gốc của kế hoạch')

      await page.reload()
      const afterReload = await getPlan(request, token, plan.id)
      expect(afterReload?.effectiveDate).toBe('2026-12-10')
      expect(afterReload?.effectiveTo).toBe('2026-12-14')
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  test('the target interval is read from the server, shown as unchanged, and the confirmation says so', async ({
    page,
    request,
  }) => {
    const token = await coachToken(request)
    const plan = await createClassPlan(request, token, `E2E ai range ${Date.now()}`, '2026-12-11', '2026-12-13')
    await createRecommendation(request, token)
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      const { target, apply } = await openNewestRecommendation(page)
      await chooseOption(target, targetPlanOption(plan.title))
      await expect(page.getByTestId('ai-target-range')).toContainText('11/12/2026 – 13/12/2026')
      // The date inputs of a NEW plan are not offered while an existing plan is the target.
      await expect(page.getByText('Hiệu lực từ ngày *')).toHaveCount(0)
      await apply.click()
      await expect(page.getByTestId('ai-replace-warning')).toContainText('Khoảng hiệu lực của kế hoạch được giữ nguyên')
      // Nothing was sent by the first press.
      expect((await getPlan(request, token, plan.id))?.currentVersionNo).toBe(1)
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  // M3 (frontend part). The same recommendation cannot be applied twice from the UI.
  test('a recommendation that was applied cannot be applied again from the UI, even with a double click', async ({
    page,
    request,
  }) => {
    const token = await coachToken(request)
    const plan = await createClassPlan(request, token, `E2E ai once ${Date.now()}`, '2026-12-10', '2026-12-12')
    await createRecommendation(request, token)
    const applyPosts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST' && /\/api\/ai\/recommendations\/\d+\/apply$/.test(req.url())) applyPosts.push(req.url())
    })
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      const { target, apply } = await openNewestRecommendation(page)
      await chooseOption(target, targetPlanOption(plan.title))
      await apply.click() // first press: confirmation
      await apply.dblclick() // second press (+ accidental third): only one request may leave
      await expect(page.getByTestId('ai-already-applied')).toContainText(`kế hoạch #${plan.id}`)
      await expect(apply).toBeDisabled()
      expect(applyPosts).toHaveLength(1)
      expect((await getPlan(request, token, plan.id))?.currentVersionNo).toBe(2)

      // The authoritative metadata reaches the history list.
      await page.reload()
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      await expect(page.getByTestId('ai-applied-badge').filter({ hasText: `#${plan.id}` })).toBeVisible()
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  // INTERCEPTED-RESPONSE tests: the apply POST (and a plans GET delay) are faked; everything else is real.
  test('a failed application keeps the draft, marks nothing as applied, and a retry succeeds (intercepted failure)', async ({
    page,
    request,
  }) => {
    const token = await coachToken(request)
    const plan = await createClassPlan(request, token, `E2E ai fail ${Date.now()}`, '2026-12-10', '2026-12-14')
    await createRecommendation(request, token)
    let fail = true
    await page.route(/\/api\/ai\/recommendations\/\d+\/apply$/, (route) => {
      if (fail) {
        fail = false
        return route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Máy chủ gặp sự cố.' } })
      }
      return route.continue()
    })
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      const { target, apply } = await openNewestRecommendation(page)
      await chooseOption(target, targetPlanOption(plan.title))
      const title = page.getByPlaceholder('Nhập tiêu đề kế hoạch tập...')
      await title.fill('Tiêu đề đã sửa trước khi lỗi')
      await applyWithConfirmation(apply, page)
      await expect(page.getByText('Máy chủ gặp sự cố.')).toBeVisible()
      await expect(page.getByTestId('ai-already-applied')).toHaveCount(0)
      await expect(title).toHaveValue('Tiêu đề đã sửa trước khi lỗi')
      await expect(page.getByTestId('ai-target-range')).toContainText('10/12/2026 – 14/12/2026')
      expect((await getPlan(request, token, plan.id))?.currentVersionNo).toBe(1)

      await applyWithConfirmation(apply, page)
      await expect(page.getByTestId('ai-already-applied')).toBeVisible()
      const stored = await getPlan(request, token, plan.id)
      expect(stored?.title).toBe('Tiêu đề đã sửa trước khi lỗi')
      expect(stored?.effectiveTo).toBe('2026-12-14')
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  test('a late answer for a previously selected target plan never replaces the current one (intercepted delay)', async ({
    page,
    request,
  }) => {
    const token = await coachToken(request)
    const planA = await createClassPlan(request, token, `E2E ai A ${Date.now()}`, '2026-12-09', '2026-12-10')
    const planB = await createClassPlan(request, token, `E2E ai B ${Date.now()}`, '2026-12-16', '2026-12-18')
    await createRecommendation(request, token)
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      const { target } = await openNewestRecommendation(page)
      // Delay the FIRST target re-read (plan A) so that it answers after plan B was chosen.
      let calls = 0
      await page.route(`**/api/classes/${FX.classId}/training-plans`, async (route) => {
        calls += 1
        if (calls === 1) await new Promise((r) => setTimeout(r, 1500))
        await route.continue()
      })
      await chooseOption(target, targetPlanOption(planA.title))
      await chooseOption(target, targetPlanOption(planB.title))
      await expect(page.getByTestId('ai-target-range')).toContainText('16/12/2026 – 18/12/2026')
      await page.waitForTimeout(2000)
      await expect(page.getByTestId('ai-target-range')).toContainText('16/12/2026 – 18/12/2026')
      await expect(page.getByTestId('ai-target-range')).not.toContainText('09/12/2026')
    } finally {
      await removePlan(request, token, planA.id)
      await removePlan(request, token, planB.id)
    }
  })

  test('an initial load failure shows an error with a working retry (intercepted failure)', async ({ page }) => {
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    let fail = true
    await page.route('**/api/ai/recommendations/quota', (route) => {
      if (fail) return route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Không tải được hạn mức AI.' } })
      return route.continue()
    })
    await page.goto('/coach/ai-recommendations')
    const alert = page.getByRole('alert').filter({ hasText: 'Không tải được hạn mức AI.' })
    await expect(alert).toBeVisible()
    fail = false
    await alert.getByRole('button', { name: 'THỬ LẠI' }).click()
    await expect(alert).toHaveCount(0)
  })
})
