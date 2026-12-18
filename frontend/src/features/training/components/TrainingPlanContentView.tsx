import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import {
  DEFAULT_VISIBLE_STEPS,
  parsePlanContentForDisplay,
  type ParsedDisplayStep,
} from './planContentParser'

/** The exercises of a plan as a plain numbered list: name and dosage on one line, details in muted text below. */
function PlanTimeline({ steps, preamble }: { steps: ParsedDisplayStep[], preamble: string[] }) {
  return (
    <div className="flex flex-col gap-3">
      {preamble.length > 0 && <p className="text-sm leading-relaxed text-text-secondary">{preamble.join(' ')}</p>}
      <ol className="divide-y divide-border-divider rounded-lg border border-border-default bg-bg-card">
        {steps.map((step, idx) => (
          <li key={`${step.index}-${idx}`} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 px-4 py-3 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto]">
            <span aria-hidden="true" className="pt-px text-sm tabular-nums text-text-muted">{step.index || idx + 1}.</span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary">
                {step.title}
                {step.subtitle && <span className="ml-2 text-xs font-normal text-text-muted">{step.subtitle}</span>}
              </p>
              {step.description && <p className="mt-1 text-sm leading-relaxed text-text-secondary">{step.description}</p>}
              {step.note && <p className="mt-1 text-sm leading-relaxed text-text-secondary"><span className="font-medium text-text-primary">Lưu ý:</span> {step.note}</p>}
              {step.citation && <p className="mt-1 text-xs leading-snug text-text-muted">{step.citation}</p>}
            </div>
            {step.dosageChips.length > 0 && (
              <p className="col-start-2 mt-1 text-sm font-medium tabular-nums text-text-primary sm:col-start-3 sm:mt-0 sm:text-right">
                {step.dosageChips.join(' · ')}
              </p>
            )}
          </li>
        ))}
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
