import { useState, type FormEvent } from 'react'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { adjustReceptionInvoiceApi } from '@/features/payments/api/receptionBillingApi'
import type { ReceptionInvoiceDto } from '@/features/payments/types/receptionBilling.types'
import { useToast } from '@/hooks/useToast'
import { stripRuleCodes } from '@/utils/uiCopy'

export interface AdjustInvoiceModalProps {
  invoice: ReceptionInvoiceDto
  onClose: () => void
  onAdjusted: (created: ReceptionInvoiceDto) => void
}

/**
 * Screen: R07 · Modal điều chỉnh biên nhận (UC38, POST /api/invoices/{id}/adjust)
 * Appends an ADJUSTMENT revision pointing to the original receipt while preserving accounting immutability.
 */
export function AdjustInvoiceModal({ invoice, onClose, onAdjusted }: AdjustInvoiceModalProps) {
  const { showToast } = useToast()
  const [payerName, setPayerName] = useState(invoice.memberName)
  const [content, setContent] = useState(invoice.itemDescription)
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedPayer = payerName.trim()
    const trimmedContent = content.trim()
    const trimmedReason = reason.trim()

    if (!trimmedPayer || trimmedPayer.length > 100) {
      setErrorMsg('Tên người nộp không hợp lệ (từ 1 đến 100 ký tự).')
      return
    }
    if (!trimmedContent || trimmedContent.length > 150) {
      setErrorMsg('Nội dung biên nhận không hợp lệ (từ 1 đến 150 ký tự).')
      return
    }
    if (trimmedPayer === invoice.memberName.trim() && trimmedContent === invoice.itemDescription.trim()) {
      setErrorMsg('Vui lòng thay đổi ít nhất Tên người nộp hoặc Nội dung biên nhận.')
      return
    }
    if (trimmedReason.length < 5 || trimmedReason.length > 500) {
      setErrorMsg('Lý do điều chỉnh phải từ 5 đến 500 ký tự.')
      return
    }

    setIsSubmitting(true)
    setErrorMsg(null)
    try {
      const created = await adjustReceptionInvoiceApi(invoice.id, {
        payerName: trimmedPayer,
        content: trimmedContent,
        reason: trimmedReason,
      })
      showToast({
        variant: 'success',
        title: `Đã tạo biên nhận điều chỉnh ${created.invoiceCode}`,
        description: `Gắn với biên nhận gốc ${invoice.invoiceCode}.`,
      })
      onAdjusted(created)
      onClose()
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? stripRuleCodes(err.message) : 'Không thể điều chỉnh biên nhận lúc này.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <ManagementDialog
      title={`Điều chỉnh biên nhận · ${invoice.invoiceCode}`}
      compact
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
    >
      <form noValidate onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-[16px]">
        <p className="rounded-lg border border-border-default bg-bg-elevated px-3.5 py-2.5 font-sans text-[12px] leading-relaxed text-text-secondary">
          Hệ thống giữ nguyên biên nhận gốc và phát hành thêm một biên nhận điều chỉnh mới, đồng thời ghi nhận vào nhật ký thao tác.
        </p>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-lg border border-status-danger/40 bg-status-danger/10 px-3.5 py-2.5 font-sans text-[12.5px] font-medium text-rose-300"
          >
            {errorMsg}
          </p>
        )}

        <TextField
          label="Tên người nộp"
          required
          maxLength={100}
          value={payerName}
          disabled={isSubmitting}
          onChange={(e) => {
            setPayerName(e.target.value)
            setErrorMsg(null)
          }}
        />

        <TextField
          label="Nội dung biên nhận"
          required
          maxLength={150}
          value={content}
          disabled={isSubmitting}
          onChange={(e) => {
            setContent(e.target.value)
            setErrorMsg(null)
          }}
        />

        <label className="flex flex-col gap-[6px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-[12px] font-medium text-text-secondary">
              Lý do điều chỉnh <span className="text-brand-orange">*</span>
            </span>
            <span className="font-mono text-[11px] tabular-nums text-text-muted">
              {reason.trim().length}/500
            </span>
          </div>
          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            disabled={isSubmitting}
            onChange={(e) => {
              setReason(e.target.value)
              setErrorMsg(null)
            }}
            placeholder="Ví dụ: Điều chỉnh lại họ tên người nộp theo yêu cầu của học viên..."
            className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
          />
        </label>

        <div className="flex justify-end gap-[10px]">
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            loadingText="Đang phát hành điều chỉnh..."
          >
            Lưu điều chỉnh
          </Button>
        </div>
      </form>
    </ManagementDialog>
  )
}
