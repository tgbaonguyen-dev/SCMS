import { cn } from '@/utils/cn'

export type InlineBannerVariant = 'error' | 'warning' | 'info' | 'success'

export interface InlineBannerProps {
  variant: InlineBannerVariant
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  className?: string
}

const VARIANT_STYLES: Record<InlineBannerVariant, { container: string; title: string }> = {
  error: {
    container: 'bg-[rgba(240,71,71,0.12)] border-border-subtle',
    title: 'text-status-danger',
  },
  warning: {
    container: 'bg-[rgba(245,158,11,0.12)] border-border-subtle',
    title: 'text-status-warning',
  },
  info: {
    container: 'bg-[rgba(56,189,248,0.12)] border-border-subtle',
    title: 'text-status-info',
  },
  success: {
    container: 'bg-[rgba(34,197,94,0.12)] border-border-subtle',
    title: 'text-status-success',
  },
}

export function InlineBanner({
  variant,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: InlineBannerProps) {
  const styles = VARIANT_STYLES[variant]

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex w-full flex-col items-start gap-[4px] rounded-[4px] border p-[14px] font-sans leading-[1.45]',
        styles.container,
        className,
      )}
    >
      <p className={cn('text-[13px] font-semibold', styles.title)}>{title}</p>
      <p className="text-[12px] font-normal text-text-secondary">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 cursor-pointer text-[12px] font-semibold text-brand-orange transition-opacity hover:opacity-85"
        >
          {actionLabel} →
        </button>
      )}
    </div>
  )
}
