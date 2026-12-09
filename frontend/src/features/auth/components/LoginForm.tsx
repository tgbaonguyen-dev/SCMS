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
      <div className="flex flex-col items-start gap-[6px]">
        <h1 className="font-display text-[30px] font-bold leading-[1.2] tracking-[-0.02em] text-text-primary sm:text-[34px]">
          Đăng nhập
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.5] text-text-secondary">
          Dành cho thành viên và nhân sự Kinetra.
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

      {/* Email Field */}
      <TextField
        label="Email"
        required
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="Ví dụ: ten@example.com"
        value={values.email}
        error={fieldErrors.email}
        disabled={isSubmitting}
        onChange={(event) => onFieldChange('email', event.target.value)}
      />

      {/* Password Field + cleanly placed Forgot Password link */}
      <div className="flex w-full flex-col gap-[8px]">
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
        />
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onForgotPassword}
            className="cursor-pointer font-sans text-[12px] font-medium text-brand-orange transition-opacity hover:opacity-85"
          >
            Quên mật khẩu?
          </button>
        </div>
      </div>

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
          Đăng ký bằng Email
        </button>
      </div>
    </form>
  )
}
