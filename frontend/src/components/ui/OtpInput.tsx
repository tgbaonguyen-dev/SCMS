import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp'
import { cn } from '@/utils/cn'

export interface OtpInputProps {
  value: string
  length?: number
  disabled?: boolean
  hasError?: boolean
  onChange: (nextValue: string) => void
  onComplete?: (code: string) => void
}

/**
 * 6-box PIN input powered by `input-otp` (Emil Kowalski's pick-ui-library standard).
 * Preserves Kinetra's exact Hyperfit box styling while adding animated caret, instant paste,
 * and native SMS/email one-time-code autofill without cursor jumping.
 */
export function OtpInput({
  value,
  length = 6,
  disabled = false,
  hasError = false,
  onChange,
  onComplete,
}: OtpInputProps) {
  return (
    <OTPInput
      maxLength={length}
      pattern={REGEXP_ONLY_DIGITS}
      inputMode="numeric"
      autoComplete="one-time-code"
      value={value}
      disabled={disabled}
      aria-label="Mã xác minh OTP 6 chữ số"
      onChange={(next) => {
        const clean = next.replace(/\D/g, '').slice(0, length)
        onChange(clean)
      }}
      onComplete={(code) => {
        const clean = code.replace(/\D/g, '').slice(0, length)
        if (clean.length === length) {
          onComplete?.(clean)
        }
      }}
      containerClassName="flex w-full items-center justify-between gap-2 sm:gap-[10px]"
      render={({ slots }) => (
        <div
          role="group"
          aria-label="Mã xác minh OTP 6 chữ số"
          className="flex w-full items-center justify-between gap-2 sm:gap-[10px]"
        >
          {slots.map((slot, index) => (
            <div
              key={index}
              className={cn(
                'relative flex h-[54px] w-full max-w-[64px] flex-1 items-center justify-center rounded-[4px] border font-display text-[32px] font-bold uppercase leading-[1.2] transition-all duration-150 sm:h-[58px] sm:text-[40px]',
                hasError
                  ? 'border-[1.5px] border-status-danger bg-bg-elevated text-text-muted'
                  : slot.isActive
                    ? 'border-[1.5px] border-brand-orange bg-bg-elevated text-text-primary shadow-[0_0_0_3px_rgba(255,122,0,0.16)]'
                    : 'border-border-strong bg-bg-surface text-text-primary',
                disabled && 'cursor-not-allowed opacity-70',
              )}
            >
              <span>{slot.char ?? ''}</span>
              {slot.hasFakeCaret && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="animate-kinetra-caret h-7 w-[2px] rounded-full bg-brand-orange" />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    />
  )
}
