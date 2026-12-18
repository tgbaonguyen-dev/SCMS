import { Tooltip } from '@base-ui/react/tooltip'
import { cn } from '@/utils/cn'

interface HoverTextProps {
  /** Full text. The cell shows it clamped; resting the pointer or focus on it opens the whole text. */
  text: string
  /** Shown instead of the text when it is empty; no popup is offered then. */
  emptyLabel?: string
  lines?: 1 | 2 | 3
  className?: string
}

const CLAMP = { 1: 'line-clamp-1', 2: 'line-clamp-2', 3: 'line-clamp-3' } as const

/** Long cell text clamped to a few lines, with the full text in a popup on hover or keyboard focus. */
export function HoverText({ text, emptyLabel = '—', lines = 2, className }: HoverTextProps) {
  const value = text.trim()
  if (!value) return <p className={cn('text-sm text-text-muted', className)}>{emptyLabel}</p>
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={150}
        render={<p tabIndex={0} />}
        className={cn(
          'cursor-help break-words text-sm text-text-secondary focus-visible:outline-2 focus-visible:outline-brand-orange',
          CLAMP[lines],
          className,
        )}
      >
        {value}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner sideOffset={6} className="z-[95]">
          <Tooltip.Popup className="max-h-[min(60vh,var(--available-height))] w-80 max-w-[90vw] overflow-auto whitespace-pre-wrap rounded-lg border border-border-divider bg-bg-surface p-3 font-sans text-[13px] leading-relaxed text-text-primary shadow-xl wrap-anywhere">
            {value}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
