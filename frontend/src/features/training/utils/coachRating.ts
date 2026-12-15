import type { CoachReviewSummaryDto } from '@/features/training/api/staffTrainingApi'

/**
 * Anonymity of student reviews (SRS UC18, UC48, FR-1.19): an average rating may be shown only once the
 * center's configured minimum number of reviews (`training.coach_rating_min_reviews`, default 3) is reached.
 *
 * Uses the authoritative `meetsMinReviews` and `minReviewsRequired` fields from `GET /api/coaches/me/reviews/summary`
 * so ratings remain visible even when reviewers submitted star ratings without optional text comments.
 */
export function isCoachRatingAuthorized(
  summary:
    | Pick<CoachReviewSummaryDto, 'reviewCount' | 'meetsMinReviews' | 'minReviewsRequired'>
    | null
    | undefined,
): boolean {
  if (!summary || summary.reviewCount <= 0) return false
  if (typeof summary.meetsMinReviews === 'boolean') {
    return summary.meetsMinReviews
  }
  if (typeof summary.minReviewsRequired === 'number' && summary.minReviewsRequired > 0) {
    return summary.reviewCount >= summary.minReviewsRequired
  }
  return false
}

/** 4.9 -> "4,9" (Vietnamese decimal comma). */
export function formatRatingVi(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

export const RATING_UNAVAILABLE_TEXT =
  'Điểm đánh giá trung bình chỉ hiện khi trung tâm xác nhận đã đủ số lượt đánh giá ẩn danh tối thiểu. Hiện chưa có xác nhận đó.'
