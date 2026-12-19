import { useState, type ComponentProps, type InputHTMLAttributes } from 'react'
import { TextField } from './TextField'
import { cn } from '@/utils/cn'
import { normalizeTimeInput } from '@/utils/date'

export type TimeFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'type' | 'onChange'> & {
  value: string
  onValueChange: (value: string) => void
  label?: string
  error?: string
}

const invalidTime = 'Nhập giờ từ 00:00 đến 23:59.'

export function TimeField({ value, onValueChange, label, error, className, onBlur, ...props }: TimeFieldProps) {
  const [touched, setTouched] = useState(false)
  const normalized = normalizeTimeInput(value)
  const invalid = !props.disabled && !props.readOnly && Boolean(value) && normalized === null
  const fieldError = error || (touched && invalid ? invalidTime : undefined)

  const input: ComponentProps<'input'> = {
    ...props,
    type: 'text',
    inputMode: 'text',
    autoComplete: 'off',
    spellCheck: false,
    placeholder: props.placeholder ?? 'HH:mm',
    value,
    'aria-invalid': fieldError ? true : props['aria-invalid'],
    title: fieldError ?? props.title,
    ref: (node) => { node?.setCustomValidity(invalid ? invalidTime : '') },
    onChange: (event) => onValueChange(event.currentTarget.value),
    onBlur: (event) => {
      setTouched(true)
      if (normalized !== null && normalized !== value) onValueChange(normalized)
      onBlur?.(event)
    },
  }

  if (label) {
    return <TextField {...input} label={label} error={fieldError} className={cn('tabular-nums', className)} />
  }

  return <input {...input} className={cn(
    'h-10 w-full min-w-20 rounded-lg border border-border-strong bg-bg-surface px-3 text-sm tabular-nums text-text-primary placeholder:text-text-muted disabled:opacity-60',
    className,
    fieldError && 'border-status-danger',
  )} />
}
