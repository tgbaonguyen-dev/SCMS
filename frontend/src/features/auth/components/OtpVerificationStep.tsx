import type { FormEvent } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { OtpInput } from '@/components/ui/OtpInput'
import { formatMmSs } from '@/utils/format'
import type { LoginBannerState } from '../types/auth.types'

export interface OtpVerificationStepProps {
  totalSteps?: 3 | 4
  email: string
  otp: string
  secondsLeft: number
  resendCooldown: number
  attemptsLeft: number
  maxAttempts: number
  isExpired: boolean
  isExhausted: boolean
  isLocked: boolean
  isVerifying: boolean
  isResending: boolean
  inlineError: string | null
  errorBanner: LoginBannerState | null
  infoNotice?: string
  devOtpHint?: string
  onOtpChange: (value: string) => void
  onVerify: () => void
  onResend: () => void
}

/**
 * Shared OTP Verification UI for A02, A03, A04.
 * Matches Figma 31:241 (normal state) and 79:104 (exhausted/expired error state).
 */
export function OtpVerificationStep({
  totalSteps = 3,
  email,
  otp,
  secondsLeft,
  resendCooldown,
  attemptsLeft,
  maxAttempts,
  isExpired,
  isExhausted,
  isLocked,
  isVerifying,
  isResending,
  inlineError,
  errorBanner,
  infoNotice,
  devOtpHint,
  onOtpChange,
  onVerify,
  onResend,
}: OtpVerificationStepProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onVerify()
  }

  const formattedTime = formatMmSs(secondsLeft)
  const canResendNow = resendCooldown <= 0

  const effectiveBanner: LoginBannerState | null =
    errorBanner ??
    (isExpired
      ? {
          variant: 'error',
          title: 'Mã xác thực đã hết hạn',
          description:
            'Mã OTP hiện tại đã hết hiệu lực sau 5 phút. Vui lòng yêu cầu gửi mã OTP mới để tiếp tục.',
        }
      : null)

  return (
    <form onSubmit={handleSubmit} noValidate className="flex w-full flex-col items-start gap-[22px]">
      <div className="flex flex-col items-start gap-[6px]">
        <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
          Bước 2 / {totalSteps}{isLocked ? ' · Lỗi OTP' : ''}
        </p>
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.22] text-text-primary sm:text-[32px]">
          {isLocked ? 'XÁC MINH MÃ OTP' : 'NHẬP MÃ XÁC MINH OTP'}
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
          {infoNotice ??
            'Nhập 6 chữ số đã được gửi qua Email để xác minh địa chỉ email của bạn.'}
        </p>
      </div>

      {effectiveBanner && (
        <InlineBanner
          variant={effectiveBanner.variant}
          title={effectiveBanner.title}
          description={effectiveBanner.description}
        />
      )}

      {devOtpHint && !isLocked && (
        <InlineBanner
          variant="info"
          title={`Mã OTP giả lập (DEV): ${devOtpHint}`}
          description="Tự động hiển thị khi đang bật mock Email OTP. Bạn có thể nhập mã này để đi tiếp, hoặc nhập sai để kiểm thử giới hạn 5 lần."
        />
      )}

      <div className="flex w-full flex-col items-start gap-[10px]">
        <div className="flex w-full items-center justify-between gap-2 font-sans text-[13px] font-medium leading-[1.5]">
          <span className="truncate text-text-primary">Gửi tới {email}</span>
          <span className={isExpired ? 'text-status-danger' : 'text-brand-orange'}>
            Hết hạn sau {formattedTime}
          </span>
        </div>

        <OtpInput
          value={otp}
          disabled={isLocked || isVerifying}
          hasError={isLocked || Boolean(inlineError)}
          onChange={onOtpChange}
        />

        {inlineError && (
          <p role="alert" className="font-sans text-[12px] font-normal leading-[1.45] text-status-danger">
            {inlineError}
          </p>
        )}

        {isLocked ? (
          <p className="font-sans text-[12px] font-medium leading-[1.45] text-status-warning">
            Mã OTP hết hiệu lực sau {formattedTime} · Lượt nhập còn lại: {attemptsLeft} /{' '}
            {maxAttempts}
          </p>
        ) : (
          <div className="flex w-full items-center justify-between gap-2 font-sans text-[13px] font-medium leading-[1.5]">
            <span className={attemptsLeft < maxAttempts ? 'text-status-warning' : 'text-text-muted'}>
              {attemptsLeft < maxAttempts
                ? `Lượt nhập còn lại: ${attemptsLeft} / ${maxAttempts}`
                : `Tối đa ${maxAttempts} lần nhập sai`}
            </span>

            {canResendNow ? (
              <button
                type="button"
                disabled={isResending}
                onClick={onResend}
                className="cursor-pointer font-semibold text-brand-orange transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isResending ? 'Đang gửi lại...' : 'Gửi lại mã OTP'}
              </button>
            ) : (
              <span className="text-text-secondary">Gửi lại mã sau {resendCooldown} giây</span>
            )}
          </div>
        )}
      </div>

      {isLocked ? (
        <div className="flex w-full flex-col gap-[12px]">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            disabled
            className="border-border-subtle bg-bg-elevated text-text-muted"
          >
            XÁC NHẬN MÃ OTP
          </Button>
          <Button
            type="button"
            variant="primary"
            fullWidth
            disabled={!canResendNow}
            isLoading={isResending}
            loadingText="ĐANG GỬI MÃ MỚI..."
            onClick={onResend}
          >
            {canResendNow ? 'GỬI LẠI MÃ OTP MỚI' : `GỬI LẠI MÃ SAU ${resendCooldown} GIÂY`}
          </Button>
        </div>
      ) : (
        <Button
          type="submit"
          variant="primary"
          fullWidth
          disabled={isExhausted}
          isLoading={isVerifying}
          loadingText="ĐANG XÁC MINH..."
        >
          XÁC MINH OTP
        </Button>
      )}

      <p className="font-sans text-[13px] font-medium leading-[1.5] text-text-muted">
        Chưa nhận được Email? Kiểm tra thư mục Spam hoặc liên hệ 1900 6868.
      </p>
    </form>
  )
}
