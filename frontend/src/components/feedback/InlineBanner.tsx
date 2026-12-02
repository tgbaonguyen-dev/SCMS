import { cn } from '@/utils/cn'

export type InlineBannerVariant = 'error' | 'warning' | 'info' | 'success'

export interface InlineBannerProps {
  variant: InlineBannerVariant
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  secondaryActionLabel?: string
  onSecondaryAction?: () => void
  className?: string
}

/**
 * Shared State Pattern 02 · Inline Banner Alerts (Figma 78:35 & 79:89)
 */
const VARIANT_STYLES: Record<InlineBannerVariant, { container: string; title: string }> = {
  error: {
    container: 'bg-[rgba(240,71,71,0.1)] border-[rgba(240,71,71,0.45)]',
    title: 'text-status-danger',
  },
  warning: {
    container: 'bg-[rgba(245,173,36,0.1)] border-[rgba(245,173,36,0.45)]',
    title: 'text-status-warning',
  },
  info: {
    container: 'bg-[rgba(71,158,250,0.1)] border-[rgba(71,158,250,0.45)]',
    title: 'text-status-info',
  },
  success: {
    container: 'bg-[rgba(56,209,115,0.1)] border-[rgba(56,209,115,0.45)]',
    title: 'text-status-success',
  },
}

export function InlineBanner({
  variant,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className,
}: InlineBannerProps) {
  const styles = VARIANT_STYLES[variant]
  const hasActions = Boolean((actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction))

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex w-full flex-col items-start gap-[4px] rounded-[4px] border px-[16px] py-[12px] font-sans leading-[1.45]',
        styles.container,
        className,
      )}
    >
      <p className={cn('text-[13px] font-semibold', styles.title)}>{title}</p>
      <p className="text-[12px] font-normal text-text-secondary">{description}</p>
      {hasActions && (
        <div className="mt-1 flex flex-wrap items-center gap-4">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="cursor-pointer text-[12px] font-semibold text-brand-orange transition-opacity hover:opacity-85"
            >
              {actionLabel} →
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="cursor-pointer text-[12px] font-semibold text-text-primary underline decoration-border-strong underline-offset-2 transition-opacity hover:opacity-85"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
