import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'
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
 * 6-box PIN input matching Figma A02 Step 2 (31:263) & Error State (79:115).
 * Supports single-digit auto-advance, Backspace, ArrowLeft/Right, and 6-digit paste.
 */
export function OtpInput({
  value,
  length = 6,
  disabled = false,
  hasError = false,
  onChange,
  onComplete,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])
  const digits = Array.from({ length }, (_, index) => value[index] ?? '')

  const focusIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index))
    inputRefs.current[clamped]?.focus()
    inputRefs.current[clamped]?.select()
  }

  const updateAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '')
    if (!clean) return

    const nextDigits = [...digits]
    for (let offset = 0; offset < clean.length && index + offset < length; offset += 1) {
      nextDigits[index + offset] = clean[offset]
    }
    const nextValue = nextDigits.join('').slice(0, length)
    onChange(nextValue)

    const nextFocus = Math.min(length - 1, index + clean.length)
    focusIndex(nextFocus)

    if (nextValue.length === length) {
      onComplete?.(nextValue)
    }
  }

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return

    if (event.key === 'Backspace') {
      event.preventDefault()
      const nextDigits = [...digits]
      if (nextDigits[index]) {
        nextDigits[index] = ''
        onChange(nextDigits.join(''))
      } else if (index > 0) {
        nextDigits[index - 1] = ''
        onChange(nextDigits.join(''))
        focusIndex(index - 1)
      }
      return
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      focusIndex(index - 1)
      return
    }

    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault()
      focusIndex(index + 1)
    }
  }

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    if (disabled) return
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (!pasted) return
    event.preventDefault()
    onChange(pasted)
    focusIndex(Math.min(length - 1, pasted.length))
    if (pasted.length === length) {
      onComplete?.(pasted)
    }
  }

  return (
    <div
      role="group"
      aria-label="Mã xác minh OTP 6 chữ số"
      className="flex w-full items-center justify-between gap-2 sm:gap-[10px]"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          value={digit}
          disabled={disabled}
          aria-label={`Chữ số OTP thứ ${index + 1}`}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => updateAt(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          className={cn(
            'h-[54px] w-full max-w-[64px] flex-1 rounded-[4px] border text-center font-display text-[32px] font-bold uppercase leading-[1.2] transition-colors focus:outline-none sm:h-[58px] sm:text-[40px]',
            hasError
              ? 'border-[1.5px] border-status-danger bg-bg-elevated text-text-muted'
              : 'border-border-strong bg-bg-surface text-text-primary focus:border-[1.5px] focus:border-brand-orange',
            disabled && 'cursor-not-allowed opacity-80',
          )}
        />
      ))}
    </div>
  )
}
