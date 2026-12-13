import { expect, test, type Page } from '@playwright/test'
import { execOwnedSql } from '../../helpers/integration/db.ts'
import { createClassPlan, createRecommendation, removePlan } from '../../helpers/integration/ai.ts'
import { getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { chooseOption } from '../../helpers/base-ui-select.ts'
import { aiTargetPlanSelect, classFilterOption, classFilterSelect, targetPlanOption } from '../../helpers/integration/coach-ui.ts'

/**
 * NEW-7 — C05 history pagination. More than two pages (45 seeded + 1 real recommendation = 46 > 40) on the real backend.
 *
 * The oracle is the database: ids ordered exactly as the backend orders them (created_at DESC). The tests assert the
 * REQUEST SEQUENCE the page sends (page numbers + class filter) and the EXACT recommendation ids it shows, so a skipped
 * page (original defect: refresh after page 2, then "load more" asked for page 3) cannot pass.
 *
 * The 45 rows are inserted straight into the owned database (the AI endpoint allows only 20 requests a day per coach);
 * they are yesterday's, do not count toward the quota and are removed again after the suite.
 */
const PAGE_SIZE = 20

test.describe.configure({ mode: 'serial', timeout: 240_000 })

function clearRecommendations() {
  execOwnedSql('DELETE FROM ai_recommendations;\n')
}

function seedHistory(count: number) {
  execOwnedSql(`
INSERT INTO ai_recommendations (coach_id, class_id, request_note, context_snapshot, status, result, counts_toward_limit, created_at, completed_at)
SELECT ${FX.coach.id}, ${FX.classId}, 'E2E pagination #' || n, '{}'::jsonb, 'DONE', '[]', false,
       now() - interval '1 day' + n * interval '1 minute', now() - interval '1 day' + n * interval '1 minute'
FROM generate_series(1, ${count}) AS n;
`)
}

/** Server order of the coach's recommendations (what GET /api/ai/recommendations returns, page after page). */
function serverOrderIds(): number[] {
  const out = execOwnedSql(`\\pset tuples_only on\n\\pset format unaligned\nSELECT id FROM ai_recommendations WHERE coach_id = ${FX.coach.id} ORDER BY created_at DESC;\n`)
  return out.split('\n').map((l) => l.trim()).filter(Boolean).map(Number)
}

test.beforeEach(() => clearRecommendations())
test.afterAll(() => clearRecommendations())

interface ListCall {
  page: number
  classId: string | null
  ids: number[]
  status: number
}

function recordListCalls(page: Page): ListCall[] {
  const calls: ListCall[] = []
  page.on('response', async (res) => {
    const url = new URL(res.url())
    if (res.request().method() !== 'GET' || url.pathname !== '/api/ai/recommendations') return
    let ids: number[] = []
    try {
      ids = ((await res.json()) as { items: Array<{ id: number }> }).items.map((i) => i.id)
    } catch {
      /* non-JSON (forced failure) */
    }
    calls.push({ page: Number(url.searchParams.get('page') ?? '1'), classId: url.searchParams.get('classId'), ids, status: res.status() })
  })
  return calls
}

const cards = (page: Page) => page.getByTestId('ai-history-item')
const loadMore = (page: Page) => page.getByRole('button', { name: /^(Tải thêm|Thử tải lại trang tiếp theo)/ })
const shownIds = async (page: Page) => (await cards(page).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-recommendation-id')))))
const openHistory = (page: Page) => page.getByRole('button', { name: /^LỊCH SỬ GỢI Ý/ }).click()

test.describe('NEW-7 C05 history pagination — real API, 46 recommendations', () => {
  test('refresh after page 2, then "load more" asks for page 2 again and shows exactly the first 40 ids in server order', async ({ page, request }) => {
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    seedHistory(45)
    const plan = await createClassPlan(request, token, `Giáo án phân trang ${Date.now()}`, '2026-12-10', '2026-12-14')
    await createRecommendation(request, token)
    const expected = serverOrderIds()
    expect(expected.length).toBeGreaterThan(40)
    const pageErrors = trackPageErrors(page)
    const calls = recordListCalls(page)
    try {
      await loginCached(page, SEEDED_ACCOUNTS.coach)
      await page.goto('/coach/ai-recommendations')
      await openHistory(page)
      await expect(cards(page)).toHaveCount(PAGE_SIZE)
      expect(await shownIds(page)).toEqual(expected.slice(0, PAGE_SIZE))

      await loadMore(page).click()
      await expect(cards(page)).toHaveCount(2 * PAGE_SIZE)
      expect(await shownIds(page)).toEqual(expected.slice(0, 2 * PAGE_SIZE))

      // A successful application refreshes the history (page 1) — the trigger named in the review.
      await cards(page).first().getByRole('button', { name: 'MỞ XEM & DUYỆT' }).click()
      await chooseOption(aiTargetPlanSelect(page), targetPlanOption(plan.title))
      const apply = page.getByRole('button', { name: /ĐƯA VÀO KẾ HOẠCH TẬP/ })
      await apply.click()
      if (await page.getByTestId('ai-replace-warning').isVisible().catch(() => false)) await apply.click()
      await expect(page.getByText(/Đã đưa vào kế hoạch tập/).first()).toBeVisible()
      await expect.poll(() => calls.filter((c) => c.page === 1).length, { message: 'history was not refreshed after the application' }).toBeGreaterThanOrEqual(2)

      await openHistory(page)
      // The refresh REPLACED the list with page 1: no stale second page remains, and the cursor was reset with it.
      await expect(cards(page)).toHaveCount(PAGE_SIZE)
      expect(await shownIds(page)).toEqual(expected.slice(0, PAGE_SIZE))
      const before = calls.length
      await loadMore(page).click()
      // The request sequence is the primary evidence: after the refresh the page asks for page 2 (the original defect asked for 3).
      await expect.poll(() => calls.length, { message: 'no request was sent by "load more"' }).toBeGreaterThan(before)
      const afterRefresh = calls.slice(before)
      expect(afterRefresh.map((c) => c.page), `request sequence after the refresh was ${JSON.stringify(calls.map((c) => c.page))}`).toEqual([2])
      await expect(cards(page)).toHaveCount(2 * PAGE_SIZE)
      expect(await shownIds(page)).toEqual(expected.slice(0, 2 * PAGE_SIZE))

      await loadMore(page).click()
      await expect(cards(page)).toHaveCount(expected.length)
      await expect.poll(() => calls.length, { message: 'the third history response was not recorded' }).toBe(5)
      expect(calls.at(-1)?.page).toBe(3)
      const finalIds = await shownIds(page)
      expect(finalIds).toEqual(expected)
      expect(new Set(finalIds).size).toBe(expected.length)
      await expect(loadMore(page)).toHaveCount(0)
      expect(calls.map((c) => c.page)).toEqual([1, 2, 1, 2, 3])
      expect(calls.every((c) => c.status === 200)).toBe(true)
      expect(pageErrors).toEqual([])
    } finally {
      await removePlan(request, token, plan.id)
    }
  })

  test('a failed "load more" keeps the loaded pages and does not advance the cursor; the retry asks for the same page', async ({ page }) => {
    seedHistory(45)
    const expected = serverOrderIds()
    const calls = recordListCalls(page)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await openHistory(page)
    await expect(cards(page)).toHaveCount(PAGE_SIZE)

    let failNext = true
    await page.route('**/api/ai/recommendations?*', async (route) => {
      const url = new URL(route.request().url())
      if (failNext && url.searchParams.get('page') === '2') {
        failNext = false
        return route.fulfill({ status: 500, json: { code: 'INTERNAL_ERROR', message: 'Lỗi giả lập khi tải trang 2' } })
      }
      return route.continue()
    })
    await loadMore(page).click()
    await expect(page.getByTestId('ai-history-more-error')).toContainText('Lỗi giả lập khi tải trang 2')
    await expect(cards(page)).toHaveCount(PAGE_SIZE)
    expect(await shownIds(page)).toEqual(expected.slice(0, PAGE_SIZE))

    await loadMore(page).click()
    await expect(cards(page)).toHaveCount(2 * PAGE_SIZE)
    expect(await shownIds(page)).toEqual(expected.slice(0, 2 * PAGE_SIZE))
    // Page 2 was requested twice (the forced failure, then the retry); page 3 was never requested.
    await expect.poll(() => calls.length, { message: 'the history responses were not recorded' }).toBe(3)
    expect(calls.map((c) => `${c.page}:${c.status}`)).toEqual(['1:200', '2:500', '2:200'])
    await expect(page.getByTestId('ai-history-more-error')).toHaveCount(0)
  })

  test('a late "load more" answer is not appended after the class filter changed; the cursor follows the filtered list', async ({ page }) => {
    seedHistory(45)
    const expected = serverOrderIds()
    const calls = recordListCalls(page)
    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/ai-recommendations')
    await openHistory(page)
    await expect(cards(page)).toHaveCount(PAGE_SIZE)

    // Page 2 of the UNFILTERED list answers 3 s late; meanwhile the filter is changed to the fixture class.
    let delayed = true
    await page.route('**/api/ai/recommendations?*', async (route) => {
      const url = new URL(route.request().url())
      if (delayed && url.searchParams.get('page') === '2' && !url.searchParams.get('classId')) {
        delayed = false
        await new Promise((r) => setTimeout(r, 3000))
      }
      return route.continue()
    })
    await loadMore(page).click()
    await chooseOption(classFilterSelect(page), classFilterOption(FX.className))
    await expect.poll(() => calls.some((c) => c.classId === String(FX.classId) && c.page === 1)).toBe(true)
    await expect.poll(() => calls.some((c) => c.page === 2 && c.classId === null), { timeout: 8000 }).toBe(true)
    await page.waitForTimeout(500)

    // The stale unfiltered page 2 must not extend the filtered list (it would show 40 cards).
    await expect(cards(page)).toHaveCount(PAGE_SIZE)
    expect(await shownIds(page)).toEqual(expected.slice(0, PAGE_SIZE))
    const before = calls.length
    await loadMore(page).click()
    await expect(cards(page)).toHaveCount(2 * PAGE_SIZE)
    await expect.poll(() => calls.length, { message: 'the filtered "load more" response was not recorded' }).toBeGreaterThan(before)
    const next = calls.slice(before)
    expect(next.map((c) => [c.page, c.classId])).toEqual([[2, String(FX.classId)]])
    expect(await shownIds(page)).toEqual(expected.slice(0, 2 * PAGE_SIZE))
  })
})
