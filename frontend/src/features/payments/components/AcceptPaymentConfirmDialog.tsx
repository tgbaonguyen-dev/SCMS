import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import type { NeedsActionItemDto } from '@/features/payments/types/receptionBilling.types'
import { formatVnd } from '@/utils/currency'
import { getEnumMeta, ORDER_TYPE_META } from '@/utils/enumLabels'

export interface AcceptPaymentConfirmDialogProps {
  /** The item as the queue shows it right now; null when it is no longer in the queue. */
  item: NeedsActionItemDto | null
  /** Order code of the item the staff member chose, shown even when the item has left the queue. */
  chosenReferenceCode: string
  canConfirm: boolean
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

function Row({ label, children, testId }: { label: string; children: React.ReactNode; testId: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.06] py-2 last:border-b-0">
      <dt className="font-sans text-[12px] text-text-muted">{label}</dt>
      <dd data-testid={testId} className="text-right font-sans text-[13px] font-semibold text-text-primary">
        {children}
      </dd>
    </div>
  )
}

/**
 * Confirmation before the existing accept action (resolve with ACCEPT) of a payment exception.
 * It shows what the queue returned for the item: the authoritative order code, member, order type and the amount
 * actually received. It sends nothing itself; the page calls its own accept mutation from onConfirm.
 */
export function AcceptPaymentConfirmDialog({
  item,
  chosenReferenceCode,
  canConfirm,
  busy,
  onConfirm,
  onCancel,
}: AcceptPaymentConfirmDialogProps) {
  const orderTypeLabel = item?.orderType
    ? getEnumMeta(ORDER_TYPE_META, item.orderType, 'Chưa xác định').label
    : 'Chưa xác định'
  return (
    <ManagementDialog
      title={`Chấp nhận đơn · ${item?.referenceCode ?? chosenReferenceCode}`}
      compact
      onClose={() => {
        if (!busy) onCancel()
      }}
    >
      <div data-testid="accept-confirm-dialog" className="flex flex-col gap-4">
        {item ? (
          <>
            <dl className="rounded-lg border border-white/[0.08] bg-[#0b0d12] px-3.5 py-1">
              <Row label="Mã đơn" testId="accept-order-code">
                <span className="font-mono text-brand-orange">{item.referenceCode}</span>
              </Row>
              <Row label="Học viên" testId="accept-member">
                {item.memberName} (<span className="font-mono">{item.memberCode}</span>)
              </Row>
              <Row label="Loại đơn" testId="accept-order-type">
                {orderTypeLabel}
              </Row>
              <Row label="Số tiền đã nhận" testId="accept-received-amount">
                <span className="tabular-nums text-emerald-400">{formatVnd(item.receivedAmount)}</span>
              </Row>
              <Row label="Số tiền phải thu" testId="accept-expected-amount">
                <span className="tabular-nums">
                  {item.expectedAmount === null ? '—' : formatVnd(item.expectedAmount)}
                </span>
              </Row>
            </dl>
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 font-sans text-[12.5px] leading-[1.55] text-amber-200">
              Chấp nhận sẽ kích hoạt đơn theo đúng số tiền đã nhận và xuất biên nhận gốc cho học viên. Biên nhận đã phát hành
              không sửa, không xóa được.
            </p>
            {!busy && !canConfirm && (
              <p role="alert" className="text-sm text-status-danger">
                Thiếu thông tin xác thực của đơn hoặc giao dịch. Hãy đóng hộp thoại và tải lại hàng đợi trước khi xử lý.
              </p>
            )}
          </>
        ) : (
          <p
            role="alert"
            data-testid="accept-item-gone"
            className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3.5 py-2.5 font-sans text-[12.5px] leading-[1.55] text-rose-300"
          >
            Đơn {chosenReferenceCode} không còn trong hàng đợi (có thể đã được xử lý ở nơi khác). Không gửi thao tác nào. Đóng hộp
            thoại và xem lại hàng đợi.
          </p>
        )}
        <div className="flex justify-end gap-2.5 border-t border-white/[0.08] pt-4">
          <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
            Quay lại
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!canConfirm}
            isLoading={busy}
            loadingText="Đang chấp nhận..."
            onClick={onConfirm}
          >
            Xác nhận chấp nhận
          </Button>
        </div>
      </div>
    </ManagementDialog>
  )
}
