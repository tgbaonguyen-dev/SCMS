import type { CoachReviewSummaryDto } from '@/features/training/api/staffTrainingApi'

export function isCoachRatingAuthorized(
  summary: Pick<CoachReviewSummaryDto, 'meetsMinReviews'> | null | undefined,
): boolean {
  return summary?.meetsMinReviews === true
}

/** 4.9 -> "4,9" (Vietnamese decimal comma). */
export function formatRatingVi(value: number): string {
  return value.toFixed(1).replace('.', ',')
}

export const RATING_UNAVAILABLE_TEXT =
  'Điểm đánh giá trung bình chỉ hiện khi trung tâm xác nhận đã đủ số lượt đánh giá ẩn danh tối thiểu. Hiện chưa có xác nhận đó.'
