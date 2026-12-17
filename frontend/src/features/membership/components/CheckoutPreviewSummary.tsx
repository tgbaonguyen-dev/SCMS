import { InlineBanner } from '@/components/feedback/InlineBanner'
import { formatDateVn } from '@/utils/date'
import type { MembershipCheckoutPreview } from '../types/membership.types'

/** Effective dates and the configured ceiling of a plan purchase, from the server's preview. */
export function CheckoutPreviewSummary({ preview }: { preview: MembershipCheckoutPreview }) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <dl className="grid min-w-0 gap-2.5 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-3.5 text-[13px]">
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
          <dt className="text-text-muted">Ngày bắt đầu</dt>
          <dd className="tabular-nums text-text-primary">{formatDateVn(preview.startDateIso)}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
          <dt className="text-text-muted">Ngày hết hạn mới</dt>
          <dd className="text-right tabular-nums text-text-primary">
            {formatDateVn(preview.endDateIso)}{' '}
            <span data-testid="checkout-remaining-days" className={preview.exceedsCap ? 'text-status-danger' : 'text-text-secondary'}>
              (Tổng còn lại: {preview.totalRemainingDaysAfter} / {preview.capDays} ngày)
            </span>
          </dd>
        </div>
      </dl>
      {preview.exceedsCap && (
        <InlineBanner
          variant="warning"
          title={`Vượt giới hạn ${preview.capDays} ngày`}
          description={`Bạn chỉ có thể mua thêm tối đa ${preview.maxAllowedDays} ngày. Vui lòng chọn gói ngắn hơn.`}
        />
      )}
    </div>
  )
}
