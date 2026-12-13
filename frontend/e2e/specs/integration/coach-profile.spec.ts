import { expect, test } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'

test.describe('C08 coach profile — real API', () => {

  test('profile card is a solid surface and the rating comes only from the backend summary', async ({
    page,
    request,
  }) => {
    const pageErrors = trackPageErrors(page)
    const token = await getApiToken(request, SEEDED_ACCOUNTS.coach.email)
    const summaryRes = await request.get(`${E2E_API_BASE_URL}/api/coaches/me/reviews/summary`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const summary = (await summaryRes.json()) as {
      reviewCount: number
      avgCoachRating?: number | null
      anonymousComments?: unknown[]
    }

    await loginCached(page, SEEDED_ACCOUNTS.coach)
    await page.goto('/coach/profile')
    const rating = page.getByTestId('coach-rating')
    await expect(rating).toBeVisible()
    // M9: the average is shown only when the backend itself released anonymous comments (its signal that the
    // configured minimum was reached). The matrix over counts/thresholds is in coach-rating-privacy.spec.ts.
    if ((summary.anonymousComments?.length ?? 0) > 0 && summary.avgCoachRating != null) {
      await expect(rating).toContainText(`${summary.avgCoachRating.toFixed(1).replace('.', ',')} / 5,0`)
      await expect(rating).toContainText(`${summary.reviewCount} lượt đánh giá ẩn danh`)
    } else {
      await expect(rating).toContainText('Hiện chưa có xác nhận đó')
      await expect(rating).not.toContainText('/ 5,0')
    }

    // The card no longer lets the page pattern show through (opaque background, no blur).
    const card = rating.locator('xpath=..')
    const style = await card.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { bg: cs.backgroundColor, blur: cs.backdropFilter }
    })
    expect(style.bg).toMatch(/^rgb\(/)
    expect(style.bg).not.toContain('rgba')
    expect(style.blur === 'none' || style.blur === '').toBe(true)
    expect(pageErrors).toEqual([])
  })
})
