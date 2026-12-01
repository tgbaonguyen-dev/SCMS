import type { FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/TextField'
import type {
  LoginBannerState,
  LoginFieldErrors,
  LoginFormValues,
} from '../types/auth.types'

export interface LoginFormProps {
  values: LoginFormValues
  fieldErrors: LoginFieldErrors
  banner: LoginBannerState | null
  isSubmitting: boolean
  onFieldChange: (field: keyof LoginFormValues, value: string) => void
  onSubmit: () => void
  onForgotPassword: () => void
  onRegister: () => void
  onActivateAccount: () => void
}

/**
 * Presentational Login Form (A01 · Đăng nhập — Figma 25:234 & 79:81).
 * Contains zero API/business logic — receives all state and callbacks via props.
 */
export function LoginForm({
  values,
  fieldErrors,
  banner,
  isSubmitting,
  onFieldChange,
  onSubmit,
  onForgotPassword,
  onRegister,
  onActivateAccount,
}: LoginFormProps) {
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
      {/* Header */}
      <div className="flex flex-col items-start gap-[8px]">
        <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
          Cổng thành viên &amp; nhân sự
        </p>
        <h1 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
          ĐĂNG NHẬP TÀI KHOẢN
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
          Sử dụng số điện thoại đã đăng ký và mật khẩu của bạn.
        </p>
        <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
          <span className="text-brand-orange">*</span> Thông tin bắt buộc
        </p>
      </div>

      {/* Inline Alert Banner (Locked / Temp Locked / Unactivated / Server Error) */}
      {banner && (
        <InlineBanner
          variant={banner.variant}
          title={banner.title}
          description={banner.description}
          actionLabel={banner.action?.label}
          onAction={
            banner.action?.actionType === 'activate'
              ? onActivateAccount
              : banner.action?.actionType === 'forgot-password'
                ? onForgotPassword
                : undefined
          }
        />
      )}

      {/* Phone Number Field */}
      <TextField
        label="Số điện thoại"
        required
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="Ví dụ: 0912 345 678"
        value={values.phone}
        error={fieldErrors.phone}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('phone', event.target.value)}
      />

      {/* Password Field with embedded Forgot Password trigger */}
      <TextField
        label="Mật khẩu"
        required
        type="password"
        autoComplete="current-password"
        placeholder="Nhập mật khẩu của bạn"
        value={values.password}
        error={fieldErrors.password}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('password', event.target.value)}
        rightAdornment={
          <button
            type="button"
            onClick={onForgotPassword}
            className="cursor-pointer font-sans text-[12px] font-semibold uppercase leading-[1.25] tracking-[0.36px] text-brand-orange transition-opacity hover:opacity-85"
          >
            QUÊN MẬT KHẨU?
          </button>
        }
      />

      {/* Primary Submit CTA */}
      <Button
        type="submit"
        variant="primary"
        fullWidth
        isLoading={isSubmitting}
        loadingText="ĐANG ĐĂNG NHẬP..."
      >
        ĐĂNG NHẬP
      </Button>

      {/* Switch to Register */}
      <div className="flex flex-wrap items-center gap-[8px] font-sans text-[14px] font-normal leading-[1.55]">
        <span className="text-text-muted">Chưa có tài khoản Kinetra?</span>
        <button
          type="button"
          onClick={onRegister}
          className="cursor-pointer text-brand-orange transition-opacity hover:opacity-85"
        >
          Đăng ký bằng số điện thoại
        </button>
      </div>
    </form>
  )
}
