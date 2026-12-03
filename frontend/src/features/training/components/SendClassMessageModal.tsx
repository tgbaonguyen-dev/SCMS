import { useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import {
  sendClassMessageApi,
  type StaffClassRosterItemDto,
} from '@/features/training/api/staffTrainingApi'
import type { BackendCoachMessageDto } from '@/features/training/api/trainingApi'
import { useToast } from '@/hooks/useToast'

export interface SendClassMessageModalProps {
  classId: number
  className: string
  roster: StaffClassRosterItemDto[]
  defaultMemberId?: number
  defaultIsHomework?: boolean
  onClose: () => void
  onSent: (sent: BackendCoachMessageDto) => void
}

/**
 * Screen: C07 · Modal gửi thông báo / bài tập về nhà (UC46)
 * Wired directly to POST /api/classes/{classId}/messages.
 */
export function SendClassMessageModal({
  classId,
  className,
  roster,
  defaultMemberId,
  defaultIsHomework = true,
  onClose,
  onSent,
}: SendClassMessageModalProps) {
  const { showToast } = useToast()
  const [recipientScope, setRecipientScope] = useState<'CLASS' | 'MEMBER'>(
    defaultMemberId ? 'MEMBER' : 'CLASS',
  )
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>(
    defaultMemberId ? [defaultMemberId] : [],
  )
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [isHomework, setIsHomework] = useState(defaultIsHomework)
  const [dueDate, setDueDate] = useState('')
  const [sendEmail, setSendEmail] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const toggleMember = (memberId: number) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    )
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setErrorMsg(null)

    if (!title.trim()) {
      setErrorMsg('Vui lòng nhập tiêu đề thông báo / bài tập về nhà.')
      return
    }
    if (!content.trim()) {
      setErrorMsg('Vui lòng nhập nội dung chi tiết.')
      return
    }
    if (recipientScope === 'MEMBER' && selectedMemberIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 học viên nhận tin.')
      return
    }

    setIsSubmitting(true)
    try {
      const sent = await sendClassMessageApi(classId, {
        recipientScope,
        memberIds: recipientScope === 'MEMBER' ? selectedMemberIds : undefined,
        title: title.trim(),
        content: content.trim(),
        isHomework,
        dueDate: isHomework && dueDate ? dueDate : undefined,
        sendEmail,
      })
      showToast({
        variant: 'success',
        title: isHomework ? 'Đã gửi bài tập về nhà' : 'Đã gửi thông báo lớp',
        description: sendEmail
          ? 'Đã gửi trên hệ thống và xếp hàng gửi kèm email cho học viên.'
          : 'Học viên sẽ nhận được ngay tại mục Tin nhắn & BTVN (M08).',
      })
      onSent(sent)
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gửi tin nhắn lúc này.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-[16px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="c07-message-modal-title"
    >
      <form
        onSubmit={(e) => {
          void handleSubmit(e)
        }}
        className="flex max-h-[90vh] w-full max-w-[620px] flex-col gap-[16px] overflow-y-auto rounded-[8px] border border-border-strong bg-bg-surface p-[24px]"
      >
        <div className="flex items-start justify-between gap-[12px] border-b border-border-default pb-[12px]">
          <div>
            <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
              C07 · GỬI THÔNG BÁO / BÀI TẬP VỀ NHÀ (UC46)
            </p>
            <h2
              id="c07-message-modal-title"
              className="mt-[4px] font-display text-[22px] font-bold uppercase text-text-primary"
            >
              {className}
            </h2>
          </div>
          <Button type="button" variant="secondary" onClick={onClose}>
            Đóng
          </Button>
        </div>

        {errorMsg && <InlineBanner variant="error" title="Không gửi được" description={errorMsg} />}

        {/* Recipient scope */}
        <div className="flex flex-col gap-[8px]">
          <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
            Đối tượng nhận *
          </span>
          <div className="grid grid-cols-2 gap-[8px]">
            <button
              type="button"
              onClick={() => setRecipientScope('CLASS')}
              className={`cursor-pointer rounded-[6px] border px-[12px] py-[8px] font-sans text-[13px] font-semibold ${
                recipientScope === 'CLASS'
                  ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                  : 'border-border-default bg-bg-elevated text-text-secondary'
              }`}
            >
              Cả lớp ({roster.length} HV)
            </button>
            <button
              type="button"
              onClick={() => setRecipientScope('MEMBER')}
              className={`cursor-pointer rounded-[6px] border px-[12px] py-[8px] font-sans text-[13px] font-semibold ${
                recipientScope === 'MEMBER'
                  ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                  : 'border-border-default bg-bg-elevated text-text-secondary'
              }`}
            >
              Chọn học viên ({selectedMemberIds.length})
            </button>
          </div>

          {recipientScope === 'MEMBER' && (
            <div className="max-h-[140px] divide-y divide-border-default overflow-y-auto rounded-[6px] border border-border-default bg-bg-elevated p-[8px]">
              {roster.map((m) => (
                <label
                  key={m.memberId}
                  className="flex cursor-pointer items-center gap-[10px] px-[6px] py-[6px] font-sans text-[13px] text-text-primary"
                >
                  <input
                    type="checkbox"
                    checked={selectedMemberIds.includes(m.memberId)}
                    onChange={() => toggleMember(m.memberId)}
                    className="h-[15px] w-[15px] accent-brand-orange"
                  />
                  <span>
                    {m.memberName}{' '}
                    <span className="font-mono text-[11px] text-text-muted">
                      ({m.memberCode ?? `HV-${m.memberId}`})
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        <label className="flex flex-col gap-[6px]">
          <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
            Tiêu đề *
          </span>
          <input
            type="text"
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Bài tập bổ trợ sau buổi #4 — Sức bền & Giãn cơ"
            className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-[6px]">
          <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
            Nội dung chi tiết *
          </span>
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Nhập hướng dẫn bài tập về nhà hoặc thông báo quan trọng cho học viên..."
            className="rounded-[6px] border border-border-strong bg-bg-elevated p-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
          />
        </label>

        <div className="grid grid-cols-1 gap-[12px] rounded-[6px] border border-border-default bg-bg-elevated p-[12px] sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-[8px] font-sans text-[13px] text-text-primary">
            <input
              type="checkbox"
              checked={isHomework}
              onChange={(e) => setIsHomework(e.target.checked)}
              className="h-[16px] w-[16px] accent-brand-orange"
            />
            <span>Đánh dấu là Bài tập về nhà</span>
          </label>

          <label className="flex cursor-pointer items-center gap-[8px] font-sans text-[13px] text-text-primary">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="h-[16px] w-[16px] accent-brand-orange"
            />
            <span>Gửi kèm email thông báo</span>
          </label>

          {isHomework && (
            <label className="flex flex-col gap-[4px] sm:col-span-2">
              <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                Hạn hoàn thành BTVN (tùy chọn)
              </span>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-[36px] max-w-[220px] rounded-[6px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
          )}
        </div>

        <div className="flex justify-end gap-[10px]">
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            loadingText="ĐANG GỬI..."
          >
            GỬI NGAY
          </Button>
        </div>
      </form>
    </div>
  )
}
