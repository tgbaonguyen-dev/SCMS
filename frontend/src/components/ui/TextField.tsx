import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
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
  ...inputProps
}: TextFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = `${inputId}-error`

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

      <div
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-[4px] border bg-bg-surface px-[16px] py-[12px] transition-colors',
          error
            ? 'border-status-danger focus-within:border-status-danger'
            : 'border-border-strong focus-within:border-brand-orange',
          disabled && 'opacity-60',
        )}
      >
        <input
          id={inputId}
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
        {rightAdornment && <div className="shrink-0">{rightAdornment}</div>}
      </div>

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
