import { InlineBanner } from '@/components/feedback/InlineBanner'
import { formatDateVn } from '@/utils/date'
import type { MembershipCheckoutPreview } from '../types/membership.types'

/** Effective dates and the 180-day ceiling of a plan purchase, from the server's preview. */
export function CheckoutPreviewSummary({ preview }: { preview: MembershipCheckoutPreview }) {
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid gap-2 rounded-[6px] border border-border-default bg-bg-elevated p-[14px] text-[13px]">
        <div className="flex justify-between gap-4">
          <dt className="text-text-muted">Ngày bắt đầu</dt>
          <dd className="text-text-primary">{formatDateVn(preview.startDateIso)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-text-muted">Ngày hết hạn mới</dt>
          <dd className="text-right text-text-primary">
            {formatDateVn(preview.endDateIso)}{' '}
            <span className={preview.exceedsCap ? 'text-status-danger' : 'text-text-secondary'}>
              (Tổng còn lại: {preview.totalRemainingDaysAfter} / {preview.capDays} ngày)
            </span>
          </dd>
        </div>
      </dl>
      {preview.exceedsCap && (
        <InlineBanner
          variant="warning"
          title={`Vượt trần ${preview.capDays} ngày`}
          description={`Bạn chỉ có thể mua thêm tối đa ${preview.maxAllowedDays} ngày. Vui lòng chọn gói ngắn hơn.`}
        />
      )}
    </div>
  )
}
