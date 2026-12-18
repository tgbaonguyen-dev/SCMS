import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Clock, Gauge, Repeat } from 'lucide-react'
import {
  chipKind,
  DEFAULT_VISIBLE_STEPS,
  parsePlanContentForDisplay,
  stepMinutes,
  type ChipKind,
  type ParsedDisplayStep,
} from './planContentParser'

const CHIP_ICON = {
  time: <Clock className="h-3 w-3" aria-hidden="true" />,
  volume: <Repeat className="h-3 w-3" aria-hidden="true" />,
  intensity: <Gauge className="h-3 w-3" aria-hidden="true" />,
  other: null,
} as const

const CHIP_TONE: Record<ChipKind, string> = {
  time: 'border-status-info/30 bg-status-info/10 text-status-info',
  volume: 'border-brand-orange/30 bg-brand-orange/10 text-brand-orange',
  intensity: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
  other: 'border-border-default bg-bg-elevated text-text-secondary',
}

/** The exercises of a plan as a vertical timeline: numbered stops, coloured dosage chips, running minutes. */
function PlanTimeline({ steps, preamble }: { steps: ParsedDisplayStep[], preamble: string[] }) {
  const minutes = steps.map(stepMinutes)
  const timed = minutes.every((value) => value > 0)
  // Minute at which each step starts: the running total of the steps before it.
  const starts = minutes.map((_, idx) => minutes.slice(0, idx).reduce((sum, value) => sum + value, 0))
  return (
    <div className="flex flex-col gap-3">
      {preamble.length > 0 && (
        <p className="rounded-lg border border-border-default bg-bg-card px-3.5 py-2.5 text-[13px] leading-relaxed text-text-secondary">
          {preamble.join(' ')}
        </p>
      )}
      <ol className="flex flex-col">
        {steps.map((step, idx) => {
          const start = starts[idx]
          const end = start + minutes[idx]
          const last = idx === steps.length - 1
          return (
            <li key={`${step.index}-${idx}`} className="relative pb-3 pl-12 last:pb-0">
              {!last && <span aria-hidden="true" className="absolute left-4 top-9 bottom-0 w-px bg-border-default" />}
              <span aria-hidden="true"
                className="absolute left-0 top-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-brand-orange/40 bg-brand-orange/10 text-xs font-bold tabular-nums text-brand-orange">
                {String(step.index || idx + 1).padStart(2, '0')}
              </span>
              <div className="flex flex-col gap-1.5 rounded-xl border border-border-default bg-bg-card px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 text-sm font-semibold text-text-primary">
                    {step.title}
                    {step.subtitle && <span className="ml-2 text-xs font-normal text-text-muted">{step.subtitle}</span>}
                  </p>
                  {timed && (
                    <span className="shrink-0 text-xs tabular-nums text-text-muted">Phút {Math.round(start)}–{Math.round(end)}</span>
                  )}
                </div>
                {step.dosageChips.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {step.dosageChips.map((chip, chipIdx) => {
                      const kind = chipKind(chip)
                      return (
                        <li key={`${chip}-${chipIdx}`}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums ${CHIP_TONE[kind]}`}>
                          {CHIP_ICON[kind]}{chip}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {step.description && <p className="text-[13px] leading-relaxed text-text-secondary">{step.description}</p>}
                {step.note && (
                  <p className="rounded-md bg-bg-elevated px-2.5 py-1.5 text-xs leading-relaxed text-text-secondary">
                    <span className="font-semibold text-text-primary">Lưu ý:</span> {step.note}
                  </p>
                )}
                {step.citation && <p className="text-[11px] leading-snug text-text-muted/70">{step.citation}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export interface TrainingPlanContentViewProps {
  content: string | null | undefined
  compact?: boolean
  /** Show every step without the "show more" toggle (use inside scrolling dialogs). */
  showAll?: boolean
  /** Lay the steps out as a timeline instead of a compact list. Always shows every step. */
  timeline?: boolean
}

export function TrainingPlanContentView({
  content,
  compact = false,
  showAll = false,
  timeline = false,
}: TrainingPlanContentViewProps) {
  const safeContent = typeof content === 'string' ? content : ''
  const [expanded, setExpanded] = useState(false)
  const parsed = useMemo(() => parsePlanContentForDisplay(safeContent), [safeContent])

  if (parsed.steps.length === 0) {
    return (
      <div
        className={[
          'rounded-xl border border-border-default bg-bg-card font-sans text-text-secondary whitespace-pre-line',
          compact
            ? 'px-3.5 py-2.5 text-[12px] leading-[1.65]'
            : 'px-4 py-3.5 text-[13px] leading-[1.7]',
        ].join(' ')}
      >
        {safeContent.trim() || 'Chưa có nội dung chi tiết.'}
      </div>
    )
  }

  if (timeline) return <PlanTimeline steps={parsed.steps} preamble={parsed.preamble} />

  const hasOverflow = !showAll && parsed.steps.length > DEFAULT_VISIBLE_STEPS
  const visibleSteps =
    hasOverflow && !expanded ? parsed.steps.slice(0, DEFAULT_VISIBLE_STEPS) : parsed.steps

  return (
    <div className="overflow-hidden rounded-xl border border-border-default bg-bg-card">
      {parsed.preamble.length > 0 && (
        <div className="border-b border-white/[0.06] bg-white/[0.015] px-4 py-2.5 font-sans text-[12px] leading-relaxed text-text-secondary">
          {parsed.preamble.join(' ')}
        </div>
      )}

      <ol className="divide-y divide-white/[0.06]">
        {visibleSteps.map((step, idx) => {
          const stepLabel = String(step.index || idx + 1).padStart(2, '0')
          return (
            <li
              key={`${stepLabel}-${idx}`}
              className={[
                'flex items-start gap-3 transition-colors hover:bg-white/[0.015]',
                compact ? 'px-3.5 py-2.5' : 'px-4 py-3',
              ].join(' ')}
            >
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md border border-brand-orange/30 bg-brand-orange/10 px-1.5 font-sans text-[11px] font-bold tabular-nums text-brand-orange"
              >
                {stepLabel}
              </span>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={[
                      'font-sans font-semibold text-text-primary',
                      compact ? 'text-[13px]' : 'text-[13.5px]',
                    ].join(' ')}
                  >
                    {step.title}
                  </span>
                  {step.subtitle && (
                    <span className="font-sans text-[12px] text-text-muted">{step.subtitle}</span>
                  )}
                  {step.dosageChips.map((chip, chipIdx) => (
                    <span
                      key={`${chip}-${chipIdx}`}
                      className="inline-flex items-center rounded-md border border-border-default bg-white/[0.06] px-2 py-0.5 font-sans text-xs font-medium tabular-nums text-text-primary"
                    >
                      {chip}
                    </span>
                  ))}
                </div>

                {step.description && (
                  <p className="font-sans text-[13px] leading-relaxed text-text-secondary">
                    {step.description}
                  </p>
                )}

                {step.note && (
                  <p className="font-sans text-[12px] leading-relaxed text-text-muted">
                    <span className="font-medium text-text-secondary">Lưu ý:</span> {step.note}
                  </p>
                )}

                {step.citation && (
                  <p className="font-sans text-[11px] leading-snug text-text-muted/70">
                    {step.citation}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {hasOverflow && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-white/[0.06] bg-white/[0.02] px-4 py-2.5 font-sans text-[12px] font-medium text-text-secondary transition-colors hover:bg-white/[0.04] hover:text-brand-orange"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              Thu gọn
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              Xem tất cả {parsed.steps.length} bài tập
            </>
          )}
        </button>
      )}
    </div>
  )
}
