import { useId, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { DatePicker } from '@/components/ui/DatePicker'
import { cn } from '@/utils/cn'

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id?: string
  label: string
  required?: boolean
  error?: string
  rightAdornment?: ReactNode
}

export function TextField({
  id,
  label,
  required = false,
  error,
  rightAdornment,
  className,
  disabled,
  type,
  ...inputProps
}: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = `${inputId}-error`
  const isPasswordType = type === 'password'
  const [showPassword, setShowPassword] = useState(false)
  const resolvedType = isPasswordType ? (showPassword ? 'text' : 'password') : type

  return (
    <div className="flex w-full flex-col items-start gap-[8px]">
      <label
        htmlFor={inputId}
        className="font-sans text-[13px] font-medium leading-[1.5] text-text-primary"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="text-brand-orange">
            {' '}
            *
          </span>
        )}
      </label>

      {type === 'date' ? (
        <DatePicker
          id={inputId}
          name={inputProps.name}
          value={typeof inputProps.value === 'string' ? inputProps.value : ''}
          min={typeof inputProps.min === 'string' ? inputProps.min : undefined}
          max={typeof inputProps.max === 'string' ? inputProps.max : undefined}
          required={required}
          disabled={disabled}
          readOnly={inputProps.readOnly}
          placeholder={inputProps.placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn('min-h-[46px] w-full px-4 py-3', className)}
          onChange={(e) => {
            inputProps.onChange?.(e as unknown as ChangeEvent<HTMLInputElement>)
          }}
        />
      ) : (
        <div
          className={cn(
            'flex w-full items-center justify-between gap-3 rounded-[7px] border bg-[#0b0d12] px-[16px] py-[12px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] transition-[border-color,background-color,box-shadow] duration-150',
            error
              ? 'border-status-danger focus-within:border-status-danger'
              : 'border-white/[0.12] hover:border-white/[0.24] focus-within:border-brand-orange focus-within:bg-[#0e1017] focus-within:ring-2 focus-within:ring-brand-orange/25',
            disabled && 'opacity-60',
          )}
        >
          <input
            id={inputId}
            type={resolvedType}
            required={required}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className={cn(
              'min-w-0 flex-1 bg-transparent font-sans text-[14px] font-normal leading-[1.55] text-text-primary',
              'placeholder:text-text-muted focus:outline-none',
              className,
            )}
            {...inputProps}
          />
          {isPasswordType && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="shrink-0 cursor-pointer text-text-muted transition-colors hover:text-text-primary focus-visible:text-brand-orange focus-visible:outline-none disabled:cursor-not-allowed"
            >
              {showPassword ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px] fill-none stroke-current stroke-[1.8]"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 3l18 18M10.58 10.58a2 2 0 1 0 2.84 2.84M9.88 5.09A9.77 9.77 0 0 1 12 4.88c5 0 9.27 3.11 11 7.5a11.8 11.8 0 0 1-3.17 4.49M6.61 6.61A11.8 11.8 0 0 0 1 12.38c1.73 4.39 6 7.5 11 7.5 1.72 0 3.35-.37 4.82-1.04"
                  />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-[18px] w-[18px] fill-none stroke-current stroke-[1.8]"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M2.46 12C3.73 7.94 7.52 5 12 5s8.27 2.94 9.54 7c-1.27 4.06-5.06 7-9.54 7s-8.27-2.94-9.54-7Z"
                  />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          )}
          {rightAdornment && <div className="shrink-0">{rightAdornment}</div>}
        </div>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="font-sans text-[12px] font-normal leading-[1.45] text-status-danger"
        >
          {error}
        </p>
      )}
    </div>
  )
}
