import type { CoachReviewSummaryDto } from '@/features/training/api/staffTrainingApi'
import {
  formatRatingVi,
  isCoachRatingAuthorized,
  RATING_UNAVAILABLE_TEXT,
} from '@/features/training/utils/coachRating'

/** Anonymous class and Coach averages of one class (UC48); never exposes student identity. */
export function CoachRatingStrip({ summary, testIdPrefix }: {
  summary: CoachReviewSummaryDto
  testIdPrefix: string
}) {
  return (
    <section aria-label="Đánh giá ẩn danh"
      className="flex flex-wrap items-center justify-between gap-[12px] rounded-[8px] border border-border-default bg-bg-surface px-[18px] py-[14px]">
      <div className="flex flex-wrap items-center gap-[16px] font-sans text-[13px]">
        <span className="font-semibold uppercase tracking-[0.4px] text-brand-orange">
          Đánh giá ẩn danh của lớp:
        </span>
        {isCoachRatingAuthorized(summary) ? (
          <>
            <span className="text-text-primary">
              Điểm lớp:{' '}
              <strong data-testid={`${testIdPrefix}-class-rating`}>
                {summary.avgClassRating != null ? `${formatRatingVi(summary.avgClassRating)}★` : '—'}
              </strong>
            </span>
            <span className="text-text-primary">
              Điểm HLV:{' '}
              <strong data-testid={`${testIdPrefix}-coach-rating`}>
                {summary.avgCoachRating != null ? `${formatRatingVi(summary.avgCoachRating)}★` : '—'}
              </strong>
            </span>
            <span className="text-text-muted">({summary.reviewCount} lượt đánh giá)</span>
          </>
        ) : (
          <span className="text-text-muted" data-testid={`${testIdPrefix}-rating-hidden`}>
            {RATING_UNAVAILABLE_TEXT}
          </span>
        )}
      </div>
      <span className="font-sans text-[12px] text-text-muted">Danh tính học viên đánh giá được ẩn hoàn toàn.</span>
    </section>
  )
}
