import type { CoachReviewSummaryDto } from '@/features/training/api/staffTrainingApi'

/**
 * Anonymity of student reviews (SRS UC18, UC48, FR-1.19): an average rating may be shown only once the
 * trung tâm's configured minimum number of reviews (`training.coach_rating_min_reviews`, default 3) is reached.
 *
 * The summary endpoint returns the averages even for a single review and exposes neither the configured minimum nor a
 * visibility flag, and a Coach cannot read system settings. The ONLY server-side signal that the minimum was reached is
 * that the backend returns `anonymousComments` solely when `reviewCount >= minimum` (it hides them otherwise). So the
 * frontend treats the rating as authorized ONLY when that signal is present and shows a truthful "unavailable" state in
 * every other case. This is deliberately conservative: a coach above the minimum whose reviewers wrote no comment does
 * not see the average either. It is a UI measure only: the API still returns the averages to direct callers.
 * Restoring the full behaviour needs a backend field such as `ratingVisible: boolean` (or `minReviews`) on the summary.
 */
export function isCoachRatingAuthorized(
  summary: Pick<CoachReviewSummaryDto, 'anonymousComments'> | null | undefined,
): boolean {
  return Boolean(summary && Array.isArray(summary.anonymousComments) && summary.anonymousComments.length > 0)
}

/** 4.9 -> "4,9" (Vietnamese decimal comma). */
export function formatRatingVi(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

export const RATING_UNAVAILABLE_TEXT =
  'Điểm đánh giá trung bình chỉ hiện khi trung tâm xác nhận đã đủ số lượt đánh giá ẩn danh tối thiểu. Hiện chưa có xác nhận đó.'
