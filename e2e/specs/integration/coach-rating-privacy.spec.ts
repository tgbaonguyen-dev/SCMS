import { openManagedCoachProfile } from '../../helpers/coach-profile.ts'
import { expect, test, type Page } from '@playwright/test'
import { getSystemSetting, setSystemSetting } from '../../helpers/integration/db.ts'
import { E2E_API_BASE_URL, getApiToken, loginCached, SEEDED_ACCOUNTS, trackPageErrors } from '../../helpers/auth.ts'
import { FX } from '../../helpers/integration/fixtures.ts'
import { pickClass } from '../../helpers/integration/coach-ui.ts'

/**
 * M9: the minimum number of anonymous reviews is configurable (`training.coach_rating_min_reviews`) and a Coach cannot read
 * it, while the summary endpoint returns averages for any count. The frontend therefore shows the averages ONLY when the
 * backend released the anonymous comments (its only signal that the minimum was reached) and otherwise a truthful
 * "unavailable" state that never exposes the count or the average.
 */

const CLASS_LABEL = FX.classLabel

/** Emulates the backend rule: comments are released only when reviewCount >= configured minimum. */
function backendSummary(count: number, minReviews: number) {
  return {
    reviewCount: count,
    avgClassRating: count > 0 ? 4.5 : null,
    avgCoachRating: count > 0 ? 4.9 : null,
    anonymousComments: count >= minReviews && count > 0 ? ['Nhận xét ẩn danh'] : [],
  }
}

async function interceptSummary(page: Page, body: unknown) {
  await page.route('**/api/coaches/*/reviews/summary*', (route) => route.fulfill({ json: body }))
}

test.describe('M9 rating privacy — intercepted matrix (labelled: summary response is emulated, everything else is real)', () => {
  for (const minReviews of [3, 5]) {
    for (const count of [0, 1, 2, 3, 4, 5]) {
      const expectedVisible = count > 0 && count >= minReviews
      test(`threshold ${minReviews}, ${count} review(s): C03 and G03 ${expectedVisible ? 'show' : 'hide'} the average`, async ({ page }) => {
        const pageErrors = trackPageErrors(page)
        await loginCached(page, SEEDED_ACCOUNTS.coach)
        await interceptSummary(page, backendSummary(count, minReviews))

        await page.goto('/coach/sessions')
        await pickClass(page, CLASS_LABEL)
        if (expectedVisible) {
          await expect(page.getByTestId('c03-coach-rating')).toHaveText('4,9★')
          await expect(page.getByTestId('c03-class-rating')).toHaveText('4,5★')
        } else {
          const hidden = page.getByTestId('c03-rating-hidden')
          await expect(hidden).toBeVisible()
          await expect(hidden).not.toContainText(/\d/) // no count, no average, no assumed threshold
          await expect(page.getByTestId('c03-coach-rating')).toHaveCount(0)
          await expect(page.locator('body')).not.toContainText('4,9')
        }

        const manager = await page.context().browser()!.newPage()
        await loginCached(manager, SEEDED_ACCOUNTS.manager)
        await interceptSummary(manager, backendSummary(count, minReviews))
        await openManagedCoachProfile(manager)
        const rating = manager.getByTestId('coach-rating')
        await expect(rating).toBeVisible()
        if (expectedVisible) {
          await expect(rating).toContainText(`4,9 / 5,0 (${count} lượt đánh giá ẩn danh)`)
        } else {
          await expect(rating).not.toContainText('/ 5,0')
          await expect(rating).not.toContainText(/\d/)
        }
        await manager.close()
        expect(pageErrors).toEqual([])
      })
    }
  }
})

test.describe('M9 rating privacy — real backend and real configuration', () => {
  test('raising the configured minimum hides the average even when the review count is unchanged', async ({ page, request }) => {
    const original = getSystemSetting('training.coach_rating_min_reviews')
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const read = async () => {
      const res = await request.get(`${E2E_API_BASE_URL}/api/coaches/me/reviews/summary`, { headers: { Authorization: `Bearer ${token}` } })
      expect(res.ok()).toBeTruthy()
      return (await res.json()) as { reviewCount: number; avgCoachRating: number | null; anonymousComments: unknown[] }
    }
    try {
      setSystemSetting('training.coach_rating_min_reviews', '99')
      const summary = await read()
      expect(summary.anonymousComments, 'backend must withhold comments below the configured minimum').toHaveLength(0)

      await loginCached(page, SEEDED_ACCOUNTS.manager)
      await openManagedCoachProfile(page)
      const rating = page.getByTestId('coach-rating')
      await expect(rating).toContainText('Hiện chưa có xác nhận đó')
      await expect(rating).not.toContainText('/ 5,0')
      if (summary.avgCoachRating != null) {
        // The API still returns the average to a direct caller: the UI hides it, the API does not (documented limitation).
        await expect(page.locator('body')).not.toContainText(summary.avgCoachRating.toFixed(1).replace('.', ','))
      }
    } finally {
      setSystemSetting('training.coach_rating_min_reviews', original)
    }
    expect(getSystemSetting('training.coach_rating_min_reviews')).toBe(original)
  })
})
