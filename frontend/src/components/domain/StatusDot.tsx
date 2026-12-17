import { cn } from '@/utils/cn'

export type StatusDotTone = 'success' | 'orange' | 'warning' | 'danger' | 'muted' | 'info'

export interface StatusDotProps {
  tone?: StatusDotTone
  label: string
  className?: string
  textClassName?: string
}

const DOT_COLOR: Record<StatusDotTone, { dot: string; text: string }> = {
  success: { dot: 'bg-status-success', text: 'text-status-success' },
  orange: { dot: 'bg-brand-orange', text: 'text-brand-orange' },
  warning: { dot: 'bg-status-warning', text: 'text-status-warning' },
  danger: { dot: 'bg-status-danger', text: 'text-status-danger' },
  info: { dot: 'bg-status-info', text: 'text-status-info' },
  muted: { dot: 'bg-text-muted', text: 'text-text-muted' },
}

export function StatusDot({ tone = 'muted', label, className, textClassName }: StatusDotProps) {
  const palette = DOT_COLOR[tone]
  return (
    <span data-status-dot={tone} className={cn('inline-flex shrink-0 items-center gap-[6px] whitespace-nowrap font-sans text-[13px] font-medium leading-[1.5]', palette.text, className)}>
      <span aria-hidden="true" className={cn('h-[6px] w-[6px] shrink-0 rounded-full', palette.dot)} />
      <span className={textClassName}>{label}</span>
    </span>
  )
}
