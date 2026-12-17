import { openManagedCoachProfile } from '../../helpers/coach-profile.ts'
import { expect, test } from '@playwright/test'
import {
  E2E_API_BASE_URL,
  getApiToken,
  loginCached,
  SEEDED_ACCOUNTS,
  trackPageErrors,
} from '../../helpers/auth.ts'

test.describe('G03 coach profile — real API', () => {

  test('manager sees the selected coach rating from the backend summary', async ({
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
      meetsMinReviews?: boolean
      anonymousComments?: unknown[]
    }

    await loginCached(page, SEEDED_ACCOUNTS.manager)
    await openManagedCoachProfile(page)
    const rating = page.getByTestId('coach-rating')
    await expect(rating).toBeVisible()
    if ((summary.meetsMinReviews ?? ((summary.anonymousComments?.length ?? 0) > 0)) && summary.avgCoachRating != null) {
      await expect(rating).toContainText(`${summary.avgCoachRating.toFixed(1).replace('.', ',')} / 5,0`)
      await expect(rating).toContainText(`${summary.reviewCount} lượt đánh giá ẩn danh`)
    } else {
      await expect(rating).toContainText('Hiện chưa có xác nhận đó')
      await expect(rating).not.toContainText('/ 5,0')
    }

    expect(pageErrors).toEqual([])
  })
})
