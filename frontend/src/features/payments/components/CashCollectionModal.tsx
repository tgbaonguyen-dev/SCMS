import { useMemo, useState, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import {
  collectCashOrderApi,
  downloadReceptionInvoicePdfApi,
} from '@/features/payments/api/receptionBillingApi'
import type {
  CollectCashResponse,
  ReceptionOrderDto,
} from '@/features/payments/types/receptionBilling.types'
import { useToast } from '@/hooks/useToast'
import { formatVnd, formatVndInput, parseVndInput } from '@/utils/currency'
import { stripRuleCodes } from '@/utils/uiCopy'

/** The backend validator (CashPaymentRequestValidator) allows at most 150 characters for the collection note. */
export const CASH_NOTE_MAX_LENGTH = 150

/** An order that already exists, or a draft that `prepareOrder` turns into one when the cash is confirmed. */
export type CashCollectionOrder = Pick<ReceptionOrderDto, 'memberName' | 'memberCode' | 'itemName' | 'amount'> &
  Partial<Pick<ReceptionOrderDto, 'id' | 'orderCode'>>

export interface CashCollectionModalProps {
  order: CashCollectionOrder
  /** Required when `order` has no id: creates the order right before the cash is collected. */
  prepareOrder?: () => Promise<{ id: number; orderCode: string }>
  /** Shown under the order summary, e.g. the effective dates of a plan. */
  details?: ReactNode
  /** When set, the collection is refused and this is shown as the reason. */
  blockedMessage?: string
  onClose: () => void
  onCollected: (result: CollectCashResponse) => void
}

/**
 * Screen: R06 · Modal thu tiền mặt tại quầy (UC36); also the single confirm step of the R04 cash plan sale
 * Calculates change amount automatically, calls POST /api/orders/{id}/cash,
 * and immediately exposes the Print / Download PDF receipt button (AC).
 */
export function CashCollectionModal({ order, prepareOrder, details, blockedMessage, onClose, onCollected }: CashCollectionModalProps) {
  const { showToast } = useToast()
  const [amountInput, setAmountInput] = useState<string>(() => formatVndInput(String(order.amount)))
  const [note, setNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [result, setResult] = useState<CollectCashResponse | null>(null)
  // A draft becomes an order once; a retry after a failed collection must reuse it, never buy twice.
  const [created, setCreated] = useState<{ id: number; orderCode: string }>()
  const orderId = order.id ?? created?.id
  const orderCode = order.orderCode ?? created?.orderCode

  const parsedAmount = parseVndInput(amountInput)
  const amountReceived = Number.isNaN(parsedAmount) ? 0 : parsedAmount
  const changeAmount = amountReceived - order.amount
  const isInsufficient = amountReceived < order.amount

  const quickAmounts = useMemo(() => {
    const exact = order.amount
    const round100k = Math.ceil(exact / 100_000) * 100_000
    const round500k = Math.ceil(exact / 500_000) * 500_000
    const set = new Set<number>([exact, round100k, round500k, round500k + 500_000])
    return Array.from(set).sort((a, b) => a - b)
  }, [order.amount])

  const handleConfirmCash = async () => {
    if (blockedMessage) return
    if (isInsufficient) {
      setErrorMsg('Số tiền khách đưa phải lớn hơn hoặc bằng số tiền phải thu.')
      return
    }
    // The note is sent trimmed, so the trimmed length is what the server validates.
    const trimmedNote = note.trim()
    if (trimmedNote.length > CASH_NOTE_MAX_LENGTH) {
      setErrorMsg(`Ghi chú thu tiền tối đa ${CASH_NOTE_MAX_LENGTH} ký tự.`)
      return
    }
    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      let id = orderId
      if (id === undefined) {
        if (!prepareOrder) throw new Error('Chưa tạo được đơn hàng.')
        const draft = await prepareOrder()
        setCreated(draft)
        id = draft.id
      }
      const res = await collectCashOrderApi(id, {
        amountReceived,
        note: trimmedNote || undefined,
      })
      setResult(res)
      onCollected(res)
      showToast({
        variant: 'success',
        title: `Thu tiền mặt thành công · ${res.invoice.invoiceCode}`,
        description: `Đơn ${res.order.orderCode} đã thanh toán và phát hành biên nhận.`,
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? stripRuleCodes(err.message) : 'Không thể thu tiền mặt lúc này.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handlePrintPdf = async () => {
    if (!result) return
    setIsDownloadingPdf(true)
    try {
      const file = await downloadReceptionInvoicePdfApi(result.invoice.id, result.invoice)
      const url = URL.createObjectURL(file.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.filename ?? `${result.invoice.invoiceCode}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast({
        variant: 'success',
        title: `Đã tải biên nhận PDF ${result.invoice.invoiceCode}`,
        description: 'Mở tệp PDF để in khổ A5 đưa cho khách hàng.',
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? stripRuleCodes(err.message) : 'Không thể tải PDF biên nhận.')
    } finally {
      setIsDownloadingPdf(false)
    }
  }

  return (
    <ManagementDialog
      title={orderCode ? `Thu tiền mặt · Đơn #${orderCode}` : 'Thu tiền mặt · Bán gói tại quầy'}
      compact
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
    >
      <div className="flex flex-col gap-[18px]">
        {/* Order Summary */}
        <div className="flex flex-col gap-[8px] rounded-[6px] border border-border-default bg-bg-elevated p-[14px] font-sans text-[13px]">
          <div className="flex justify-between gap-4">
            <span className="text-text-muted">Học viên</span>
            <strong className="text-text-primary">
              {order.memberName} ({order.memberCode})
            </strong>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-text-muted">Nội dung đơn</span>
            <strong className="text-right text-text-primary">{order.itemName}</strong>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-t border-border-default pt-[8px]">
            <span className="font-semibold text-text-secondary">Số tiền phải thu</span>
            <span className="font-display text-[24px] font-bold text-brand-orange">
              {formatVnd(order.amount)}
            </span>
          </div>
        </div>

        {details}

        {blockedMessage && !result && (
          <InlineBanner variant="warning" title="Chưa thể thu tiền" description={blockedMessage} />
        )}

        {errorMsg && (
          <InlineBanner variant="error" title="Không thể thu tiền" description={errorMsg} />
        )}

        {!result ? (
          <>
            <div className="flex flex-col gap-[8px]">
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-text-secondary">
                  Tiền khách đưa (₫) *
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(formatVndInput(e.target.value))
                    setErrorMsg(null)
                  }}
                  placeholder="VD: 1.500.000"
                  className="h-[44px] rounded-[6px] border border-border-strong bg-bg-elevated px-[14px] font-mono text-[18px] font-bold text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              {/* Quick preset denomination buttons */}
              <div className="flex flex-wrap gap-[8px]">
                {quickAmounts.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmountInput(formatVndInput(String(preset)))
                      setErrorMsg(null)
                    }}
                    className={`cursor-pointer rounded-[4px] border px-[10px] py-[5px] font-mono text-[12px] transition-colors ${
                      amountReceived === preset
                        ? 'border-brand-orange bg-brand-orange font-semibold text-text-inverse'
                        : 'border-border-default bg-bg-elevated text-text-secondary hover:border-brand-orange hover:text-text-primary'
                    }`}
                  >
                    {formatVnd(preset)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-[6px]">
              <span className="flex items-baseline justify-between gap-2 font-sans text-[12px] font-medium text-text-secondary">
                <span>Ghi chú thu tiền (không bắt buộc)</span>
                <span
                  data-testid="cash-note-counter"
                  className={`tabular-nums ${note.trim().length > CASH_NOTE_MAX_LENGTH ? 'text-rose-300' : 'text-text-muted'}`}
                >
                  {note.length}/{CASH_NOTE_MAX_LENGTH}
                </span>
              </span>
              <input
                type="text"
                maxLength={CASH_NOTE_MAX_LENGTH}
                value={note}
                disabled={isSubmitting}
                onChange={(e) => {
                  setNote(e.target.value)
                  setErrorMsg(null)
                }}
                placeholder="Ví dụ: Khách thanh toán đủ tại quầy sáng..."
                className="h-[40px] rounded-[6px] border border-border-default bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>

            {/* Auto-calculated change box */}
            <div className="flex items-center justify-between rounded-[6px] border border-border-default bg-bg-elevated px-[16px] py-[14px]">
              <span className="font-sans text-[13px] font-semibold text-text-secondary">
                Tiền thối lại cho khách
              </span>
              <span
                className={`font-display text-[24px] font-bold ${
                  isInsufficient ? 'text-rose-400' : 'text-emerald-400'
                }`}
              >
                {isInsufficient
                  ? `Thiếu ${formatVnd(Math.abs(changeAmount))}`
                  : formatVnd(changeAmount)}
              </span>
            </div>

            <div className="flex items-center justify-end gap-[10px] pt-[4px]">
              <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={isInsufficient || isSubmitting || Boolean(blockedMessage)}
                isLoading={isSubmitting}
                loadingText="ĐANG XÁC NHẬN THU..."
                onClick={() => {
                  void handleConfirmCash()
                }}
              >
                XÁC NHẬN THU TIỀN MẶT
              </Button>
            </div>
          </>
        ) : (
          /* Post-payment Success State with immediate Print PDF Receipt button (AC) */
          <div className="flex flex-col gap-[16px]">
            <InlineBanner
              variant="success"
              title={`Đã thu tiền mặt & phát hành biên nhận #${result.invoice.invoiceCode}`}
              description={`Tiền thối lại: ${formatVnd(result.changeAmount)}. Gói thành viên / ghi danh lớp đã được kích hoạt tự động.`}
            />

            <div className="flex flex-wrap items-center justify-end gap-[10px]">
              <Button type="button" variant="secondary" onClick={onClose}>
                Hoàn tất & Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                isLoading={isDownloadingPdf}
                loadingText="ĐANG XUẤT PDF..."
                onClick={() => {
                  void handlePrintPdf()
                }}
              >
                IN / TẢI BIÊN NHẬN PDF (A5)
              </Button>
            </div>
          </div>
        )}
      </div>
    </ManagementDialog>
  )
}
