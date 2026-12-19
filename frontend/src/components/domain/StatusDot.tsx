import { cn } from '@/utils/cn'

export type StatusDotTone = 'success' | 'orange' | 'warning' | 'danger' | 'muted' | 'info'

export interface StatusDotProps {
  tone?: StatusDotTone
  label: string
  className?: string
  /** Layout classes only: a status always takes the colour of its tone. */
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

// Layout classes of `textClassName` still apply; colour classes are dropped so the tone decides the colour.
const COLOUR_CLASS = /^text-(text|status|brand|white|black|\[)/
const layoutOnly = (value?: string) => value?.split(/\s+/).filter((name) => name && !COLOUR_CLASS.test(name)).join(' ')

export function StatusDot({ tone = 'muted', label, className, textClassName }: StatusDotProps) {
  const palette = DOT_COLOR[tone]
  return (
    <span data-status-dot={tone} className={cn('inline-flex shrink-0 items-center whitespace-nowrap font-sans text-[13px] font-medium leading-[1.5]', palette.text, className)}>
      <span className={layoutOnly(textClassName)}>{label}</span>
    </span>
  )
}
