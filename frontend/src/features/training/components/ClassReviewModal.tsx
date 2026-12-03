import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'

export interface SubmittedReviewData {
  classRating: number
  coachRating: number
  comment: string
  submittedAtIso: string
}

export interface ClassReviewModalProps {
  open: boolean
  className: string
  coachName: string
  coachChangedDuringClass?: boolean
  daysLeftToReview: number
  existingReview?: SubmittedReviewData
  onClose: () => void
  onSubmit: (review: SubmittedReviewData) => void
}

function StarRow({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: number
  disabled: boolean
  onChange: (rating: number) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="font-sans text-[13px] font-medium text-text-primary">
          {label} <span className="text-brand-orange">*</span>
        </span>
        <span className="font-sans text-[12px] font-semibold text-brand-orange">
          {value > 0 ? `${value} / 5 sao` : 'Chưa chọn'}
        </span>
      </div>
      <div className="flex items-center gap-2">
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= value
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              onClick={() => onChange(star)}
              aria-label={`${label}: ${star} sao`}
              className={`flex h-[42px] w-[42px] cursor-pointer items-center justify-center rounded-[4px] border font-display text-[20px] transition-colors disabled:cursor-default ${
                active
                  ? 'border-brand-orange bg-brand-orange/20 text-brand-orange'
                  : 'border-border-subtle bg-[#151413] text-text-muted hover:border-border-strong hover:text-text-secondary'
              }`}
            >
              ★
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * Screen: M09 · Đánh giá lớp & Huấn luyện viên (Modal) | UC48, FR-4.12 | Figma: 04 · Role — Member (37:156)
 */
export function ClassReviewModal({
  open,
  className,
  coachName,
  coachChangedDuringClass,
  daysLeftToReview,
  existingReview,
  onClose,
  onSubmit,
}: ClassReviewModalProps) {
  const [classRating, setClassRating] = useState(existingReview?.classRating ?? 0)
  const [coachRating, setCoachRating] = useState(existingReview?.coachRating ?? 0)
  const [comment, setComment] = useState(existingReview?.comment ?? '')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!open) return null

  const isReadOnly = Boolean(existingReview)
  const isExpired = !isReadOnly && daysLeftToReview <= 0

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isReadOnly || isExpired) return
    setErrorMsg(null)

    if (classRating < 1 || classRating > 5) {
      setErrorMsg('Vui lòng chọn số sao đánh giá cho lớp học (1–5 sao).')
      return
    }
    if (coachRating < 1 || coachRating > 5) {
      setErrorMsg('Vui lòng chọn số sao đánh giá cho Huấn luyện viên (1–5 sao).')
      return
    }
    if (comment.trim().length > 2000) {
      setErrorMsg('Nhận xét không được vượt quá 2.000 ký tự.')
      return
    }

    onSubmit({
      classRating,
      coachRating,
      comment: comment.trim(),
      submittedAtIso: new Date().toISOString(),
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-review-modal-title"
    >
      <div className="flex w-full max-w-[520px] flex-col gap-[18px] rounded-[4px] border border-border-strong bg-[#121212] p-[28px] shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-sans text-[11px] font-semibold tracking-[0.44px] text-brand-orange uppercase">
              UC48 · ĐÁNH GIÁ SAU KHÓA HỌC
            </span>
            <h2
              id="class-review-modal-title"
              className="font-display text-[22px] font-bold uppercase text-text-primary"
            >
              {isReadOnly ? 'ĐÁNH GIÁ ĐÃ GỬI' : 'ĐÁNH GIÁ LỚP & HUẤN LUYỆN VIÊN'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="cursor-pointer font-sans text-[18px] text-text-muted hover:text-text-primary"
          >
            ✕
          </button>
        </div>

        <div className="rounded-[4px] border border-border-subtle bg-[#0c0c0c] p-3.5 font-sans text-[13px]">
          <p className="font-semibold text-text-primary">{className}</p>
          <p className="mt-0.5 text-text-secondary">
            Huấn luyện viên được chấm: <strong className="text-brand-orange">{coachName}</strong>
            {coachChangedDuringClass ? ' (người phụ trách lúc lớp kết thúc)' : ''}
          </p>
        </div>

        {isExpired ? (
          <InlineBanner
            variant="warning"
            title="Đã hết thời gian đánh giá lớp này"
            description="Đánh giá chỉ mở trong vòng 14 ngày sau khi lớp kết thúc (FR-4.12)."
          />
        ) : null}

        {errorMsg ? (
          <InlineBanner variant="error" title="Thiếu thông tin đánh giá" description={errorMsg} />
        ) : null}

        <form onSubmit={handleSubmit} className="flex flex-col gap-[16px]" noValidate>
          <StarRow
            label="Đánh giá chất lượng lớp học"
            value={isReadOnly ? (existingReview?.classRating ?? 0) : classRating}
            disabled={isReadOnly || isExpired}
            onChange={setClassRating}
          />

          <StarRow
            label={`Đánh giá HLV ${coachName}`}
            value={isReadOnly ? (existingReview?.coachRating ?? 0) : coachRating}
            disabled={isReadOnly || isExpired}
            onChange={setCoachRating}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="review-comment" className="font-sans text-[13px] font-medium text-text-primary">
              Nhận xét thêm (tùy chọn, tối đa 2.000 ký tự)
            </label>
            <textarea
              id="review-comment"
              name="comment"
              rows={3}
              disabled={isReadOnly || isExpired}
              value={isReadOnly ? (existingReview?.comment ?? '') : comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Chia sẻ trải nghiệm về giáo trình, không gian phòng và hướng dẫn của Coach..."
              className="resize-none rounded-[4px] border border-border-subtle bg-[#151413] p-3 font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none disabled:opacity-70"
            />
          </div>

          <p className="font-sans text-[12px] leading-[1.5] text-text-muted">
            {isReadOnly
              ? 'Đánh giá này đã được lưu ở chế độ chỉ xem. Danh tính của bạn được ẩn hoàn toàn với Huấn luyện viên (FR-4.12).'
              : `Lưu ý: Đánh giá đã gửi không thể sửa lại. Còn ${daysLeftToReview} ngày để gửi đánh giá.`}
          </p>

          <div className="flex items-center justify-end gap-3 pt-1">
            <Button type="button" variant="secondary" onClick={onClose}>
              {isReadOnly || isExpired ? 'ĐÓNG' : 'ĐỂ SAU'}
            </Button>
            {!isReadOnly && !isExpired ? (
              <Button type="submit" variant="primary">
                GỬI ĐÁNH GIÁ
              </Button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  )
}
