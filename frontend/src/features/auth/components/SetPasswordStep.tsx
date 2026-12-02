import type { FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import { formatDisplayPhone } from '@/utils/format'
import type {
  LoginBannerState,
  SetPasswordErrors,
  SetPasswordValues,
} from '../types/auth.types'

export interface SetPasswordStepProps {
  phone: string
  heading: string
  subtitlePrefix?: string
  subtitleSuffix: string
  submitLabel: string
  loadingLabel: string
  footerNote: string
  values: SetPasswordValues
  fieldErrors: SetPasswordErrors
  banner: LoginBannerState | null
  isSubmitting: boolean
  showAiConsent?: boolean
  aiConsent?: boolean
  onAiConsentChange?: (checked: boolean) => void
  onFieldChange: (field: keyof SetPasswordValues, value: string) => void
  onSubmit: () => void
}

/**
 * Shared Step 3/3 Password Setup UI for A02 (31:280), A03 (31:376), and A04 (31:469).
 */
export function SetPasswordStep({
  phone,
  heading,
  subtitlePrefix = 'Số điện thoại',
  subtitleSuffix,
  submitLabel,
  loadingLabel,
  footerNote,
  values,
  fieldErrors,
  banner,
  isSubmitting,
  showAiConsent = false,
  aiConsent = false,
  onAiConsentChange,
  onFieldChange,
  onSubmit,
}: SetPasswordStepProps) {
  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit()
  }

  return (
    <form
      noValidate
      onSubmit={handleFormSubmit}
      className="flex w-full flex-col items-start gap-[22px]"
    >
      <div className="flex flex-col items-start gap-[6px]">
        <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
          Bước 3 / 3
        </p>
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary sm:text-[32px]">
          {heading}
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
          {subtitlePrefix} {formatDisplayPhone(phone)} {subtitleSuffix}
        </p>
        <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc
        </p>
      </div>

      {banner && (
        <InlineBanner
          variant={banner.variant}
          title={banner.title}
          description={banner.description}
        />
      )}

      <TextField
        label="Mật khẩu mới"
        required
        type="password"
        autoComplete="new-password"
        placeholder="Tối thiểu 8 ký tự, gồm chữ và số"
        value={values.password}
        error={fieldErrors.password}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('password', event.target.value)}
      />

      <TextField
        label="Xác nhận mật khẩu"
        required
        type="password"
        autoComplete="new-password"
        placeholder="Nhập lại mật khẩu"
        value={values.confirmPassword}
        error={fieldErrors.confirmPassword}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('confirmPassword', event.target.value)}
      />

      {showAiConsent && (
        <label className="flex cursor-pointer items-start gap-[10px] font-sans text-[13px] font-medium leading-[1.5] text-text-secondary">
          <input
            type="checkbox"
            checked={aiConsent}
            disabled={isSubmitting}
            onChange={(event) => onAiConsentChange?.(event.target.checked)}
            className="mt-[3px] h-[16px] w-[16px] shrink-0 cursor-pointer accent-brand-orange"
          />
          <span>
            Tôi đồng ý cho phép dùng dữ liệu tập luyện đã ẩn danh cho gợi ý bài tập AI (có thể đổi
            sau trong hồ sơ).
          </span>
        </label>
      )}

      <Button
        type="submit"
        variant="primary"
        fullWidth
        isLoading={isSubmitting}
        loadingText={loadingLabel}
      >
        {submitLabel}
      </Button>

      <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
        {footerNote}
      </p>
    </form>
  )
}
