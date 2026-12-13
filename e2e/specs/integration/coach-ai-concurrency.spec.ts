import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { execOwnedSql } from '../../helpers/integration/db.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { createClassPlan, createRecommendation, getPlan, removePlan, type PlanRow } from '../../helpers/integration/ai.ts'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { chooseOption } from '../../helpers/base-ui-select.ts'
import { aiTargetPlanSelect, targetPlanOption } from '../../helpers/integration/coach-ui.ts'

/**
 * C05 concurrency / context scoping (round 2: NEW-1, NEW-4, NEW-5). Real backend. The apply POST is delayed or the plans GET
 * is failed by interception ONLY where a test says so. The browser cannot make "read the target plan" + "apply" atomic:
 * NEW-5 therefore proves the mitigation (re-read right before submit, reconfirm) and nothing more.
 */
test.describe('C05 AI recommendations — concurrency and context scoping', () => {
  test.describe.configure({ timeout: 240_000, mode: 'serial' })

  const token = async (request: APIRequestContext) => getApiToken(request, SEEDED_ACCOUNTS.coach.email)

  async function storedRecommendation(request: APIRequestContext, tk: string, id: number) {
    const res = await request.get(`${E2E_API_BASE_URL}/api/ai/recommendations/${id}`, { headers: { Authorization: `Bearer ${tk}` } })
    expect(res.ok()).toBeTruthy()
    return (await res.json()) as { id: number; appliedPlanId?: number | null }
  }

  async function openHistory(page: Page) {
    await page.goto('/coach/ai-recommendations')
    await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
    await expect(page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).first()).toBeVisible()
  }

  /** Press the apply button; confirm the replace warning when it shows. */
  async function confirmAndApply(page: Page) {
    const apply = page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ })
    await apply.click()
    await expect(page.getByTestId('ai-replace-warning')).toBeVisible()
    await apply.click()
  }

  // NEW-1
  test('a late apply response for recommendation B never marks recommendation A as applied (delayed POST)', async ({ page, request }) => {
    const tk = await token(request)
    const plan = await createClassPlan(request, tk, `E2E ai late ${Date.now()}`, '2026-12-10', '2026-12-14')
    const recA = await createRecommendation(request, tk) // older
    const recB = await createRecommendation(request, tk) // newest: listed first in the history
    const pageErrors = trackPageErrors(page)
    let applyPosts: string[] = []
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.route(new RegExp(`/api/ai/recommendations/${recB}/apply$`), async (route) => {
        applyPosts.push(route.request().url())
        await new Promise((r) => setTimeout(r, 3500)) // the answer arrives after the coach switched to A
        await route.continue()
      })
      await openHistory(page)
      await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).nth(0).click() // B
      await chooseOption(aiTargetPlanSelect(page), targetPlanOption(plan.title))
      await confirmAndApply(page)
      await expect.poll(() => applyPosts.length).toBe(1)

      // While B is still being saved, the coach opens A.
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).nth(1).click() // A
      await expect(page.getByTestId('ai-other-pending')).toContainText(`#${recB}`)
      await expect(page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ })).toBeDisabled()

      // B's response arrives (the server stored it); A must not show a banner for it.
      await expect.poll(async () => (await storedRecommendation(request, tk, recB)).appliedPlanId, { timeout: 15_000 }).toBe(plan.id)
      await page.waitForTimeout(500)
      await expect(page.getByTestId('ai-already-applied')).toHaveCount(0)
      await expect(page.getByTestId('ai-other-pending')).toHaveCount(0)
      await expect(page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ })).toBeEnabled()
      await expect(page.getByText(/Đã cập nhật kế hoạch tập lên phiên bản/)).toHaveCount(0)

      // Stored state is the oracle: only B is linked to the plan, A is untouched.
      expect((await storedRecommendation(request, tk, recA)).appliedPlanId ?? null).toBeNull()
      expect((await storedRecommendation(request, tk, recB)).appliedPlanId).toBe(plan.id)
      expect((await getPlan(request, tk, plan.id))?.currentVersionNo).toBe(2)

      // The legitimate result is still visible where it belongs: B's history badge, after the refresh of metadata.
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      await expect(page.getByTestId('ai-applied-badge').filter({ hasText: `#${plan.id}` })).toHaveCount(1)
      expect(pageErrors).toEqual([])
    } finally {
      await removePlan(request, tk, plan.id)
    }
  })

  // NEW-1 (control): when the coach stays on B, the legitimate result is shown on B.
  test('staying on the recommendation that was applied still shows its banner (delayed POST, no switch)', async ({ page, request }) => {
    const tk = await token(request)
    const plan = await createClassPlan(request, tk, `E2E ai stay ${Date.now()}`, '2026-12-10', '2026-12-14')
    const rec = await createRecommendation(request, tk)
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.route(new RegExp(`/api/ai/recommendations/${rec}/apply$`), async (route) => {
        await new Promise((r) => setTimeout(r, 1500))
        await route.continue()
      })
      await openHistory(page)
      await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).nth(0).click()
      await chooseOption(aiTargetPlanSelect(page), targetPlanOption(plan.title))
      await confirmAndApply(page)
      await expect(page.getByTestId('ai-already-applied')).toContainText(`kế hoạch #${plan.id}`)
      await expect(page.getByText(/Đã cập nhật kế hoạch tập lên phiên bản/)).toBeVisible()
      expect((await storedRecommendation(request, tk, rec)).appliedPlanId).toBe(plan.id)
    } finally {
      await removePlan(request, tk, plan.id)
    }
  })

  // NEW-5
  test('a target plan changed by another client after selection is detected, nothing is overwritten, and reconfirmation applies the new dates', async ({ page, request }) => {
    const tk = await token(request)
    const plan = await createClassPlan(request, tk, `E2E ai race ${Date.now()}`, '2026-12-10', '2026-12-14')
    await createRecommendation(request, tk)
    const applyPosts: string[] = []
    page.on('request', (req) => {
      if (req.method() === 'POST' && /\/api\/ai\/recommendations\/\d+\/apply$/.test(req.url())) applyPosts.push(req.url())
    })
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await openHistory(page)
      await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).nth(0).click()
      await chooseOption(aiTargetPlanSelect(page), targetPlanOption(plan.title))
      await expect(page.getByTestId('ai-target-range')).toContainText('10/12/2026 – 14/12/2026')
      const title = page.getByPlaceholder('Nhập tiêu đề kế hoạch tập...')
      await title.fill('Tiêu đề bản nháp của huấn luyện viên')

      // A second authorized client (the same coach via the API) changes the plan interval after the selection.
      const put = await request.put(`${E2E_API_BASE_URL}/api/training-plans/${plan.id}`, {
        headers: { Authorization: `Bearer ${tk}` },
        data: { title: plan.title, content: plan.content, effectiveDate: '2026-12-11', effectiveTo: '2026-12-20' },
      })
      expect(put.ok()).toBeTruthy()
      const afterOther = await getPlan(request, tk, plan.id)
      expect(afterOther?.effectiveTo).toBe('2026-12-20')
      const versionAfterOther = afterOther!.currentVersionNo

      await confirmAndApply(page)
      await expect(page.getByTestId('ai-target-changed')).toContainText('Chưa có gì được lưu')
      expect(applyPosts, 'no apply request may leave when the target changed').toHaveLength(0)
      const untouched = await getPlan(request, tk, plan.id)
      expect(untouched?.currentVersionNo).toBe(versionAfterOther)
      expect(untouched?.effectiveTo).toBe('2026-12-20')
      await expect(title).toHaveValue('Tiêu đề bản nháp của huấn luyện viên')
      await expect(page.getByTestId('ai-target-range')).toContainText('11/12/2026 – 20/12/2026')

      // The coach reviews the new interval and confirms again: only now the application is sent, with the fresh dates.
      await confirmAndApply(page)
      await expect(page.getByTestId('ai-already-applied')).toBeVisible()
      expect(applyPosts).toHaveLength(1)
      const stored = await getPlan(request, tk, plan.id)
      expect(stored?.effectiveDate).toBe('2026-12-11')
      expect(stored?.effectiveTo).toBe('2026-12-20')
      expect(stored?.currentVersionNo).toBe(versionAfterOther + 1)
      expect(stored?.title).toBe('Tiêu đề bản nháp của huấn luyện viên')
    } finally {
      await removePlan(request, tk, plan.id)
    }
  })

  // NEW-5 (round 3): the version number is the signal; the interval does not have to change.
  for (const variant of [
    { name: 'content only', change: (p: PlanRow) => ({ title: p.title, content: `${p.content}\nĐoạn nội dung thêm bởi client khác` }) },
    { name: 'title only', change: (p: PlanRow) => ({ title: `${p.title} (đổi tên bởi client khác)`, content: p.content }) },
    { name: 'version number only (identical payload)', change: (p: PlanRow) => ({ title: p.title, content: p.content }) },
  ]) {
    test(`a target plan changed by another client WITHOUT touching its dates (${variant.name}) blocks the application and keeps the draft`, async ({ page, request }) => {
      const tk = await token(request)
      const plan = await createClassPlan(request, tk, `E2E ai race ${variant.name} ${Date.now()}`, '2026-12-10', '2026-12-14')
      await createRecommendation(request, tk)
      const applyPosts: string[] = []
      page.on('request', (req) => {
        if (req.method() === 'POST' && /\/api\/ai\/recommendations\/\d+\/apply$/.test(req.url())) applyPosts.push(req.url())
      })
      try {
        await loginCached(page, SEEDED_ACCOUNTS.coach)
        await openHistory(page)
        await page.getByRole('button', { name: 'MỞ XEM & DUYỆT' }).nth(0).click()
        await chooseOption(aiTargetPlanSelect(page), targetPlanOption(plan.title))
        await expect(page.getByTestId('ai-target-range')).toContainText('10/12/2026 – 14/12/2026')
        const title = page.getByPlaceholder('Nhập tiêu đề kế hoạch tập...')
        await title.fill('Tiêu đề bản nháp của huấn luyện viên')

        // The other client keeps the SAME effective dates: only content / title / version change.
        const put = await request.put(`${E2E_API_BASE_URL}/api/training-plans/${plan.id}`, {
          headers: { Authorization: `Bearer ${tk}` },
          data: { ...variant.change(plan), effectiveDate: '2026-12-10', effectiveTo: '2026-12-14' },
        })
        expect(put.ok()).toBeTruthy()
        const afterOther = (await getPlan(request, tk, plan.id))!
        expect(afterOther.effectiveDate.slice(0, 10)).toBe('2026-12-10')
        expect(afterOther.effectiveTo.slice(0, 10)).toBe('2026-12-14')
        expect(afterOther.currentVersionNo, 'precondition: the backend bumped the version').toBe(plan.currentVersionNo + 1)

        await confirmAndApply(page)
        await page.waitForTimeout(1500)
        expect(applyPosts, 'no apply request may leave when the target plan changed (version, content or title)').toHaveLength(0)
        await expect(page.getByTestId('ai-target-changed')).toContainText('Chưa có gì được lưu')
        const untouched = (await getPlan(request, tk, plan.id))!
        expect(untouched.currentVersionNo).toBe(afterOther.currentVersionNo)
        expect(untouched.content).toBe(afterOther.content)
        expect(untouched.title).toBe(afterOther.title)
        await expect(title).toHaveValue('Tiêu đề bản nháp của huấn luyện viên')

        // Reconfirmation sends exactly one application on top of the other client's version.
        await confirmAndApply(page)
        await expect(page.getByTestId('ai-already-applied')).toBeVisible()
        expect(applyPosts).toHaveLength(1)
        const stored = (await getPlan(request, tk, plan.id))!
        expect(stored.currentVersionNo).toBe(afterOther.currentVersionNo + 1)
        expect(stored.effectiveDate.slice(0, 10)).toBe('2026-12-10')
        expect(stored.effectiveTo.slice(0, 10)).toBe('2026-12-14')
      } finally {
        await removePlan(request, tk, plan.id)
      }
    })
  }

  // NEW-4
  test('history says "plan deleted" when the deleted plan was the last one of its class, and not when the retrieval failed', async ({ page, request }) => {
    const tk = await token(request)
    const headers = { Authorization: `Bearer ${tk}` }
    const listLive = async () => ((await (await request.get(`${E2E_API_BASE_URL}/api/classes/${FX.classId}/training-plans`, { headers })).json()) as PlanRow[]).map((p) => p.id)
    const original = await listLive()
    const plan = await createClassPlan(request, tk, `E2E ai last ${Date.now()}`, '2026-12-10', '2026-12-14')
    const rec = await createRecommendation(request, tk)
    const applied = await request.post(`${E2E_API_BASE_URL}/api/ai/recommendations/${rec}/apply`, {
      headers,
      data: {
        selectedExercises: [{ name: 'Bài thử', setsReps: '3 hiệp', difficulty: 'Dễ', notes: '', sourceReference: '' }],
        title: plan.title,
        targetPlanId: plan.id,
        effectiveDate: '2026-12-10',
        effectiveTo: '2026-12-14',
      },
    })
    expect(applied.ok(), await applied.text()).toBeTruthy()
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await openHistory(page)
      const badge = page.getByTestId('ai-applied-badge').filter({ hasText: `#${plan.id}` })
      await expect(badge).toBeVisible()
      await expect(badge).not.toContainText('đã bị xóa')

      // Retrieval failure: nothing may be inferred about the plan.
      await page.route('**/api/classes/*/training-plans', (route) => route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Lỗi tải kế hoạch.' } }))
      await page.reload()
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      await expect(badge).toBeVisible()
      await expect(badge).not.toContainText('đã bị xóa')
      await expect(badge).toContainText('chưa kiểm tra được kế hoạch')
      await expect(page.getByTestId('ai-plans-unverified')).toBeVisible()
      await page.unroute('**/api/classes/*/training-plans')
      // The retry re-reads the plans (now really available) and the warning goes away without a reload.
      await page.getByTestId('ai-plans-unverified').getByRole('button', { name: 'THỬ LẠI' }).click()
      await expect(page.getByTestId('ai-plans-unverified')).toHaveCount(0)
      await expect(badge).not.toContainText('chưa kiểm tra được kế hoạch')
      await expect(badge).not.toContainText('đã bị xóa')

      // Real deletion of every live plan of the class, so the applied plan is the last one and the list ends up empty.
      for (const id of [...original, plan.id]) await removePlan(request, tk, id)
      expect(await listLive()).toEqual([])
      await page.reload()
      await page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()
      await expect(badge).toContainText('kế hoạch đã bị xóa')
    } finally {
      // Restore the fixture plans (soft-deleted rows) so later specs keep their deterministic data.
      if (original.length > 0) execOwnedSql(`UPDATE training_plans SET deleted_at = NULL WHERE id IN (${original.map(Number).join(',')});\n`)
      await removePlan(request, tk, plan.id)
    }
    expect((await listLive()).sort()).toEqual([...original].sort())
  })
})
