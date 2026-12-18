import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Search } from 'lucide-react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { Button } from '@/components/ui/Button'
import {
  sendClassMessageApi,
  type StaffClassRosterItemDto,
} from '@/features/training/api/staffTrainingApi'
import type { BackendCoachMessageDto } from '@/features/training/api/trainingApi'
import { useToast } from '@/hooks/useToast'
import { todayIso } from '@/utils/date'
import { normalizeSearch } from '@/utils/normalizeSearch'
import { DatePicker } from '@/components/ui/DatePicker'
import { Checkbox } from '@/components/ui/Checkbox'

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
  classStatus?: string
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
  classStatus,
  roster,
  defaultMemberId,
  defaultIsHomework = true,
  onClose,
  onSent,
}: SendClassMessageModalProps) {
  const { showToast } = useToast()
  const homeworkAllowed = (classStatus ?? '').toUpperCase() !== 'OPEN'
  const [recipientScope, setRecipientScope] = useState<'CLASS' | 'MEMBER'>(
    defaultMemberId ? 'MEMBER' : 'CLASS',
  )
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>(
    defaultMemberId ? [defaultMemberId] : [],
  )
  const [memberQuery, setMemberQuery] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [isHomework, setIsHomework] = useState(homeworkAllowed ? defaultIsHomework : false)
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

  // Restore focus to opener when dialog unmounts.
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null
    return () => {
      if (openerRef.current?.isConnected) openerRef.current.focus()
    }
  }, [])

  const toggleMember = (memberId: number) => {
    setSelectedMemberIds([memberId])
  }

  const validate = (): string | null => {
    if (enrolledRoster.length === 0) return 'Lớp chưa có học viên đang theo học để nhận tin.'
    if (!title.trim()) return 'Vui lòng nhập tiêu đề thông báo / bài tập về nhà.'
    if (title.trim().length > TITLE_MAX_LENGTH)
      return `Tiêu đề tối đa ${TITLE_MAX_LENGTH} ký tự.`
    if (!content.trim()) return 'Vui lòng nhập nội dung chi tiết.'
    if (content.trim().length > CONTENT_MAX_LENGTH)
      return `Nội dung tối đa ${CONTENT_MAX_LENGTH} ký tự.`
    if (recipientScope === 'MEMBER' && recipientCount !== 1)
      return 'Vui lòng chọn đúng 1 học viên nhận tin.'
    if (isHomework && dueDate && dueDate < todayIso())
      return 'Hạn hoàn thành bài tập không được ở quá khứ.'
    return null
  }

  /** Step 1: validate and ask for confirmation; nothing is sent yet. */
  const handleReview = (event?: FormEvent) => {
    event?.preventDefault()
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

  const formId = 'send-class-message-form'
  const isConfirm = stage === 'confirm'
  const showMemberSearch = enrolledRoster.length > 6
  const visibleRoster = useMemo(() => {
    const needle = normalizeSearch(memberQuery)
    if (!needle) return enrolledRoster
    return enrolledRoster.filter((m) =>
      normalizeSearch(`${m.memberName} ${m.memberCode ?? `HV-${m.memberId}`}`).includes(needle),
    )
  }, [enrolledRoster, memberQuery])
  const selectedMember = enrolledRoster.find((m) => selectedMemberIds.includes(m.memberId))

  const scopeOptions: { value: 'CLASS' | 'MEMBER'; label: string; testId?: string }[] = [
    { value: 'CLASS', label: `Cả lớp (${enrolledRoster.length} học viên)` },
    { value: 'MEMBER', label: 'Một học viên', testId: 'message-single-member' },
  ]

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-[10px]">
      <p className="font-sans text-[12px] text-text-muted">
        {isConfirm ? 'Sau khi gửi không thể thu hồi hay chỉnh sửa.' : 'Chưa gửi gì cho đến khi bạn xác nhận.'}
      </p>
      <div className="flex flex-wrap justify-end gap-[8px]">
        <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onClose}>
          Hủy
        </Button>
        {isConfirm ? (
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
          <Button
            type="button"
            variant="primary"
            disabled={enrolledRoster.length === 0}
            onClick={() => handleReview()}
          >
            XEM LẠI VÀ GỬI
          </Button>
        )}
      </div>
    </div>
  )

  return (
    <ManagementDialog
      size="standard"
      title={`Gửi thông báo / BTVN — ${className}`}
      description="Học viên nhận tin ngay trong ứng dụng. Không có chức năng nộp bài hay chấm điểm."
      footer={footer}
      onClose={() => {
        if (!submittingRef.current) onClose()
      }}
    >
      <form
        id={formId}
        noValidate
        onSubmit={handleReview}
        className="flex flex-col gap-[20px]"
      >
        {errorMsg && <InlineBanner variant="error" title="Không gửi được" description={errorMsg} />}

        {/* Recipient scope */}
        <fieldset className="flex flex-col gap-[8px]">
          <legend className="mb-[8px] font-sans text-[13px] font-semibold text-text-primary">
            Gửi tới <span className="text-brand-orange">*</span>
          </legend>
          <div
            role="radiogroup"
            aria-label="Đối tượng nhận"
            className="grid grid-cols-2 gap-[4px] rounded-[10px] border border-border-default bg-bg-surface p-[4px]"
          >
            {scopeOptions.map((option) => {
              const active = recipientScope === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={option.testId}
                  onClick={() => setRecipientScope(option.value)}
                  className={`cursor-pointer rounded-[7px] px-[12px] py-[8px] font-sans text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange ${
                    active
                      ? 'bg-brand-orange/15 text-brand-orange shadow-[inset_0_0_0_1px_rgba(255,122,0,0.45)]'
                      : 'text-text-secondary hover:bg-white/5 hover:text-text-primary'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          {recipientScope === 'MEMBER' && (
            <div className="flex flex-col gap-[8px] rounded-[10px] border border-border-default bg-bg-surface p-[8px]">
              {showMemberSearch && (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-[10px] top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-text-muted"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    aria-label="Tìm học viên"
                    placeholder="Tìm theo tên hoặc mã học viên"
                    className="h-[36px] w-full rounded-[8px] border border-border-default bg-bg-elevated pl-[32px] pr-[10px] font-sans text-[13px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
                  />
                </div>
              )}
              <div className="flex max-h-[184px] flex-col gap-[4px] overflow-y-auto pr-[2px]">
                {visibleRoster.length === 0 && (
                  <p className="px-[8px] py-[10px] font-sans text-[13px] text-text-muted">
                    Không có học viên phù hợp.
                  </p>
                )}
                {visibleRoster.map((m) => {
                  const checked = selectedMemberIds.includes(m.memberId)
                  return (
                    <label
                      key={m.memberId}
                      className={`flex cursor-pointer items-center gap-[10px] rounded-[8px] border px-[10px] py-[8px] font-sans text-[13px] transition-colors focus-within:outline-2 focus-within:outline-brand-orange ${
                        checked
                          ? 'border-brand-orange/50 bg-brand-orange/10 text-text-primary'
                          : 'border-transparent text-text-secondary hover:bg-white/5 hover:text-text-primary'
                      }`}
                    >
                      <input
                        type="radio"
                        name="recipient"
                        data-testid={`recipient-${m.memberId}`}
                        checked={checked}
                        onChange={() => toggleMember(m.memberId)}
                        className="h-4 w-4 shrink-0 accent-brand-orange"
                      />
                      <span className="min-w-0 flex-1 truncate">{m.memberName}</span>
                      <span className="shrink-0 font-mono text-[11px] text-text-muted">
                        {m.memberCode ?? `HV-${m.memberId}`}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </fieldset>

        {/* Title */}
        <div className="flex flex-col gap-[6px]">
          <div className="flex items-baseline justify-between gap-[8px]">
            <label htmlFor="class-message-title" className="font-sans text-[13px] font-semibold text-text-primary">
              Tiêu đề <span className="text-brand-orange">*</span>
            </label>
            <span className="font-sans text-[12px] text-text-muted">
              {title.length}/{TITLE_MAX_LENGTH}
            </span>
          </div>
          <input
            id="class-message-title"
            type="text"
            value={title}
            maxLength={TITLE_MAX_LENGTH}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Bài tập bổ trợ sau buổi 4 — Sức bền và giãn cơ"
            className="h-[42px] rounded-[8px] border border-border-strong bg-bg-surface px-[12px] font-sans text-[14px] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
          />
        </div>

        {/* Content */}
        <div className="flex flex-col gap-[6px]">
          <div className="flex items-baseline justify-between gap-[8px]">
            <label htmlFor="class-message-content" className="font-sans text-[13px] font-semibold text-text-primary">
              Nội dung chi tiết <span className="text-brand-orange">*</span>
            </label>
            <span className="font-sans text-[12px] text-text-muted">
              {content.length}/{CONTENT_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="class-message-content"
            rows={5}
            maxLength={CONTENT_MAX_LENGTH}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Nhập hướng dẫn bài tập về nhà hoặc thông báo quan trọng cho học viên..."
            className="resize-y rounded-[8px] border border-border-strong bg-bg-surface p-[12px] font-sans text-[14px] leading-relaxed text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none"
          />
        </div>

        {/* Homework */}
        <div
          className={`flex flex-col gap-[12px] rounded-[10px] border p-[12px] transition-colors ${
            homeworkAllowed && isHomework
              ? 'border-brand-orange/40 bg-brand-orange/5'
              : 'border-border-default bg-bg-surface'
          }`}
        >
          <label
            className={`flex items-start gap-[10px] font-sans text-[13px] ${
              homeworkAllowed ? 'cursor-pointer text-text-primary' : 'cursor-not-allowed text-text-muted'
            }`}
          >
            <Checkbox
              checked={homeworkAllowed && isHomework}
              disabled={!homeworkAllowed}
              onChange={(e) => setIsHomework(e.target.checked)}
              className="mt-[2px] h-[16px] w-[16px] accent-brand-orange"
            />
            <span className="flex flex-col gap-[2px]">
              <span className="font-semibold">Đánh dấu là Bài tập về nhà</span>
              <span className="text-[12px] text-text-muted">
                {homeworkAllowed
                  ? 'Học viên sẽ thấy tin này trong mục bài tập về nhà.'
                  : 'Chỉ giao bài tập về nhà khi lớp đang diễn ra.'}
              </span>
            </span>
          </label>

          {homeworkAllowed && isHomework && (
            <div className="flex flex-col gap-[6px] border-t border-border-default pt-[12px]">
              <span className="font-sans text-[12px] font-medium text-text-secondary">
                Hạn hoàn thành (không bắt buộc)
              </span>
              <DatePicker
                value={dueDate}
                min={todayIso()}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-[38px] max-w-[220px] rounded-[8px] border border-border-default bg-bg-elevated px-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>
          )}
        </div>

        {isConfirm && (
          <div
            role="alertdialog"
            aria-label="Xác nhận gửi tin nhắn"
            data-testid="c07-confirm"
            className="flex flex-col gap-[6px] rounded-[10px] border border-status-warning/50 bg-status-warning/10 p-[14px]"
          >
            <p className="font-sans text-[13px] font-semibold text-text-primary">
              {recipientScope === 'CLASS'
                ? `Tin nhắn sẽ được gửi tới cả lớp (${recipientCount} học viên đang theo học).`
                : selectedMember
                  ? `Tin nhắn sẽ được gửi tới ${selectedMember.memberName}.`
                  : `Tin nhắn sẽ được gửi tới ${recipientCount} học viên đã chọn.`}
            </p>
            <p className="font-sans text-[12px] text-text-secondary">
              Sau khi gửi không thể thu hồi hay chỉnh sửa.
            </p>
          </div>
        )}
      </form>
    </ManagementDialog>
  )
}
