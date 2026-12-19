import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/utils/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  fullWidth?: boolean
  isLoading?: boolean
  loadingText?: string
  children: ReactNode
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-orange text-text-inverse hover:bg-brand-orange-hover active:bg-brand-orange-active',
  secondary:
    'border border-border-strong bg-bg-surface text-text-primary hover:border-text-secondary',
  ghost: 'bg-transparent text-text-muted hover:bg-white/5 hover:text-text-primary',
  danger: 'bg-status-danger text-text-inverse hover:bg-status-danger/85',
}

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  isLoading = false,
  loadingText,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      data-ui-button={variant}
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg',
        'font-sans text-sm font-semibold leading-normal',
        size === 'sm' ? 'min-h-9 px-3 py-1.5' : 'min-h-10 px-4 py-2',
        'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
        'disabled:cursor-not-allowed disabled:opacity-60',
        VARIANT_CLASSES[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {isLoading ? (loadingText ?? 'Đang xử lý...') : children}
    </button>
  )
}
