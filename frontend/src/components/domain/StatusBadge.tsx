import { cn } from '@/utils/cn'

export type StatusBadgeTone = 'success' | 'orange' | 'warning' | 'danger' | 'muted' | 'info'

const TONE: Record<StatusBadgeTone, string> = {
  success: 'bg-status-success/15 text-status-success',
  orange: 'bg-brand-orange/15 text-brand-orange',
  warning: 'bg-status-warning/15 text-status-warning',
  danger: 'bg-status-danger/15 text-status-danger',
  info: 'bg-status-info/15 text-status-info',
  muted: 'bg-white/[0.08] text-text-secondary',
}

/** Small coloured pill for categories and counts (level, closure type, quantities). */
export function StatusBadge({ tone = 'muted', children, className }: { tone?: StatusBadgeTone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 font-sans text-xs font-semibold leading-normal', TONE[tone], className)}>
      {children}
    </span>
  )
}
