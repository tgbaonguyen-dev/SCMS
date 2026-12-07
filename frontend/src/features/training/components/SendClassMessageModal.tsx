import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import {
  sendClassMessageApi,
  type StaffClassRosterItemDto,
} from '@/features/training/api/staffTrainingApi'
import type { BackendCoachMessageDto } from '@/features/training/api/trainingApi'
import { useToast } from '@/hooks/useToast'
import { todayIso } from '@/utils/date'

const TITLE_MAX_LENGTH = 150
const CONTENT_MAX_LENGTH = 2000
/**
 * Email delivery is NOT implemented by the backend (SendClassMessageAsync only records the flag),
 * and `message.email` is not enforced server-side. The UI therefore never offers it and never
 * sends `sendEmail = true`; students are notified in the app only.
 */
const EMAIL_DELIVERY_SUPPORTED = false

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
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [stage, setStage] = useState<'edit' | 'confirm'>('edit')
  const submittingRef = useRef(false)
  const openerRef = useRef<HTMLElement | null>(null)

  /** Only members who actually joined (paid) receive class messages. */
  const enrolledRoster = useMemo(
    () => roster.filter((m) => (m.status ?? '').toUpperCase() === 'ENROLLED'),
    [roster],
  )
  const recipientCount =
    recipientScope === 'CLASS'
      ? enrolledRoster.length
      : selectedMemberIds.filter((id) => enrolledRoster.some((m) => m.memberId === id)).length

  // Dialog lifecycle: remember the opener, close on Escape (unless sending), restore focus.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingRef.current) onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      openerRef.current?.focus?.()
    }
  }, [])

  const toggleMember = (memberId: number) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    )
  }

  const validate = (): string | null => {
    if (enrolledRoster.length === 0) return 'Lớp chưa có học viên đang theo học để nhận tin.'
    if (!title.trim()) return 'Vui lòng nhập tiêu đề thông báo / bài tập về nhà.'
    if (title.trim().length > TITLE_MAX_LENGTH)
      return `Tiêu đề tối đa ${TITLE_MAX_LENGTH} ký tự.`
    if (!content.trim()) return 'Vui lòng nhập nội dung chi tiết.'
    if (content.trim().length > CONTENT_MAX_LENGTH)
      return `Nội dung tối đa ${CONTENT_MAX_LENGTH} ký tự.`
    if (recipientScope === 'MEMBER' && recipientCount === 0)
      return 'Vui lòng chọn ít nhất 1 học viên nhận tin.'
    if (isHomework && dueDate && dueDate < todayIso())
      return 'Hạn hoàn thành bài tập không được ở quá khứ.'
    return null
  }

  /** Step 1: validate and ask for confirmation; nothing is sent yet. */
  const handleReview = (event: FormEvent) => {
    event.preventDefault()
    if (stage === 'confirm') return
    const problem = validate()
    setErrorMsg(problem)
    if (!problem) setStage('confirm')
  }

  /** Step 2: the irreversible send, guarded against double submission. */
  const handleSubmit = async () => {
    if (submittingRef.current) return
    const problem = validate()
    if (problem) {
      setErrorMsg(problem)
      setStage('edit')
      return
    }
    setErrorMsg(null)
    submittingRef.current = true
    setIsSubmitting(true)
    try {
      const sent = await sendClassMessageApi(classId, {
        recipientScope,
        memberIds: recipientScope === 'MEMBER' ? selectedMemberIds : undefined,
        title: title.trim(),
        content: content.trim(),
        isHomework,
        dueDate: isHomework && dueDate ? dueDate : undefined,
        sendEmail: EMAIL_DELIVERY_SUPPORTED,
      })
      showToast({
        variant: 'success',
        title: isHomework ? 'Đã gửi bài tập về nhà' : 'Đã gửi thông báo lớp',
        description: `Đã gửi tới ${recipientCount} học viên trong hệ thống.`,
      })
      onSent(sent)
      onClose()
    } catch (err) {
      // Draft stays untouched; return to the form so the coach can fix it and retry.
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gửi tin nhắn lúc này.')
      setStage('edit')
    } finally {
      submittingRef.current = false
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
        noValidate
        onSubmit={handleReview}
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

        <p className="font-sans text-[13px] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc · Không có chức năng nộp bài
          hay chấm điểm.
        </p>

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
              Cả lớp ({enrolledRoster.length} HV)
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
              {enrolledRoster.map((m) => (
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
            Tiêu đề * <span className="font-normal normal-case text-text-muted">({title.length}/{TITLE_MAX_LENGTH})</span>
          </span>
          <input
            type="text"
            value={title}
            maxLength={TITLE_MAX_LENGTH}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Bài tập bổ trợ sau buổi #4 — Sức bền & Giãn cơ"
            className="h-[40px] rounded-[6px] border border-border-strong bg-bg-elevated px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-[6px]">
          <span className="font-sans text-[12px] font-semibold uppercase text-text-secondary">
            Nội dung chi tiết * <span className="font-normal normal-case text-text-muted">({content.length}/{CONTENT_MAX_LENGTH})</span>
          </span>
          <textarea
            rows={4}
            maxLength={CONTENT_MAX_LENGTH}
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

          <div className="flex items-start gap-[8px] font-sans text-[13px] text-text-muted" data-testid="c07-email-unsupported">
            <input
              type="checkbox"
              checked={false}
              disabled
              aria-label="Gửi kèm email thông báo (chưa hỗ trợ)"
              className="mt-[2px] h-[16px] w-[16px]"
            />
            <span>
              Gửi kèm email thông báo
              <span className="block text-[12px]">
                Chưa hỗ trợ ở phiên bản hiện tại. Học viên nhận thông báo trong ứng dụng.
              </span>
            </span>
          </div>

          {isHomework && (
            <label className="flex flex-col gap-[4px] sm:col-span-2">
              <span className="font-sans text-[11px] font-semibold uppercase text-text-muted">
                Hạn hoàn thành BTVN (tùy chọn)
              </span>
              <input
                type="date"
                value={dueDate}
                min={todayIso()}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-[36px] max-w-[220px] rounded-[6px] border border-border-default bg-bg-surface px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </label>
          )}
        </div>

        {stage === 'confirm' && (
          <div
            role="alertdialog"
            aria-label="Xác nhận gửi tin nhắn"
            data-testid="c07-confirm"
            className="flex flex-col gap-[8px] rounded-[6px] border border-status-warning bg-bg-elevated p-[14px]"
          >
            <p className="font-sans text-[13px] text-text-primary">
              {recipientScope === 'CLASS'
                ? `Tin nhắn sẽ được gửi tới cả lớp (${recipientCount} học viên đang theo học).`
                : `Tin nhắn sẽ được gửi tới ${recipientCount} học viên đã chọn.`}{' '}
              Sau khi gửi không thể thu hồi hay chỉnh sửa.
            </p>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-[10px]">
          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Hủy
          </Button>
          {stage === 'confirm' ? (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => setStage('edit')}
              >
                Quay lại sửa
              </Button>
              <Button
                type="button"
                variant="primary"
                isLoading={isSubmitting}
                loadingText="ĐANG GỬI..."
                onClick={() => {
                  void handleSubmit()
                }}
              >
                XÁC NHẬN GỬI
              </Button>
            </>
          ) : (
            <Button type="submit" variant="primary" disabled={enrolledRoster.length === 0}>
              XEM LẠI VÀ GỬI
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
