import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import type { Gender } from '@/features/auth/types/auth.types'
import { visibleParQQuestions } from '../schemas/healthDeclaration'
import { PROFILE_TEXT_MAX_LENGTH } from '../schemas/memberProfileValidation'
import {
  PAR_Q_QUESTIONS,
  type MemberHealthDeclaration,
  type ParQAnswer,
} from '../types/memberProfile.types'

const OPTIONS: readonly { value: ParQAnswer; label: string }[] = [
  { value: 'YES', label: 'Có' },
  { value: 'NO', label: 'Không' },
  { value: '', label: 'Bỏ trống' },
]

function formatHealthDeclaredAt(iso?: string): string | null {
  if (!iso) return null
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(parsed)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`
}

/** PAR-Q+ editor (FR-1.24). It is saved together with the profile form named by formId. */
export function HealthDeclarationSection({
  formId,
  gender,
  value,
  onChange,
  hasHealthFlag,
  healthDeclaredAt,
  noteError,
  isSaving,
}: {
  formId?: string
  gender: Gender
  value: MemberHealthDeclaration
  onChange: (value: MemberHealthDeclaration) => void
  /** As stored on the server; it changes only after a save. */
  hasHealthFlag: boolean
  healthDeclaredAt?: string
  noteError?: string
  isSaving: boolean
}) {
  const declaredAtLabel = formatHealthDeclaredAt(healthDeclaredAt)
  const showWarning = formId
    ? hasHealthFlag
    : visibleParQQuestions(gender).some(({ key }) => value.answers[key] === 'YES')

  return (
    <section
      aria-labelledby="health-declaration-title"
      className={formId ? "flex flex-col gap-[16px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[28px] backdrop-blur-[8px]" : "flex w-full flex-col gap-3"}
    >
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
        <div className="flex flex-col gap-1">
          <h3
            id="health-declaration-title"
            className="font-display text-[20px] font-bold uppercase text-text-primary"
          >
            KHAI BÁO SỨC KHỎE (PAR-Q+)
          </h3>
          <p className="font-sans text-[13px] text-text-secondary">
            Không bắt buộc và không chặn đăng ký lớp. Giúp Huấn luyện viên điều chỉnh cường độ an
            toàn cho bạn.
          </p>
        </div>
        {declaredAtLabel ? (
          <span className="shrink-0 rounded-[3px] border border-border-subtle bg-[#151413] px-2.5 py-1 font-sans text-[11px] font-medium text-text-muted">
            Cập nhật gần nhất: {declaredAtLabel}
          </span>
        ) : null}
      </div>

      {showWarning ? (
        <InlineBanner
          variant="warning"
          title="Khuyến nghị tham khảo ý kiến bác sĩ"
          description="Khai báo có ít nhất một câu trả lời 'Có'. Bạn vẫn đăng ký lớp bình thường, nhưng nên hỏi ý kiến bác sĩ trước khi tập nặng."
        />
      ) : null}

      <fieldset disabled={isSaving} className="contents">
        <ol className="flex flex-col divide-y divide-border-divider">
          {visibleParQQuestions(gender).map((item) => {
            const current = value.answers[item.key] ?? ''
            const labelId = `parq-${item.key}`
            return (
              <li
                key={item.key}
                className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
              >
                <p id={labelId} className="font-sans text-[13px] leading-[1.55] text-text-primary">
                  {PAR_Q_QUESTIONS.indexOf(item) + 1}. {item.question}
                </p>
                <div role="group" aria-labelledby={labelId} className="flex shrink-0 items-center gap-2">
                  {OPTIONS.map((option) => {
                    const active = current === option.value
                    return (
                      <button
                        key={option.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onChange({
                            ...value,
                            answers: { ...value.answers, [item.key]: option.value },
                          })
                        }
                        className={`cursor-pointer rounded-[3px] border px-3 py-1.5 font-sans text-[12px] transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                          active
                            ? 'border-brand-orange bg-brand-orange text-text-inverse font-semibold'
                            : 'border-border-subtle bg-[#121212] font-semibold text-text-muted hover:border-border-strong hover:text-text-secondary'
                        }`}
                      >
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </li>
            )
          })}
        </ol>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="profile-health-notes" className="font-sans text-[13px] font-medium text-text-primary">
            Ghi chú sức khỏe (mô tả thêm khi có câu trả lời Có)
          </label>
          <textarea
            id="profile-health-notes"
            name="healthNotes"
            rows={2}
            maxLength={PROFILE_TEXT_MAX_LENGTH}
            aria-invalid={Boolean(noteError)}
            aria-describedby={noteError ? 'profile-health-notes-error' : undefined}
            value={value.healthNotes}
            onChange={(e) => onChange({ ...value, healthNotes: e.target.value })}
            placeholder="VD: Đang dùng thuốc huyết áp"
            className="resize-none rounded-[4px] border border-border-subtle bg-[#151413] p-3.5 font-sans text-[14px] leading-[1.55] text-text-primary placeholder:text-text-muted focus:border-brand-orange focus:outline-none disabled:opacity-60"
          />
          {noteError ? (
            <p id="profile-health-notes-error" role="alert" className="font-sans text-[12px] text-status-danger">
              {noteError}
            </p>
          ) : null}
        </div>
      </fieldset>

      {formId && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-divider pt-4">
          <p className="font-sans text-[12px] text-text-muted">
            Nút lưu bên dưới sẽ cập nhật đồng thời Thông tin hồ sơ cá nhân và Khai báo sức khỏe PAR-Q+.
          </p>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            isLoading={isSaving}
            loadingText="ĐANG LƯU HỒ SƠ..."
          >
            LƯU THAY ĐỔI HỒ SƠ &amp; KHAI BÁO
          </Button>
        </div>
      )}
    </section>
  )
}
