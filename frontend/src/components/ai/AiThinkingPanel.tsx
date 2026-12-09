import { useState } from 'react'
import { CheckCircle2, ChevronDown, Loader2, ShieldCheck } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { BorderBeam } from '@/components/ui/motion/BorderBeam'
import { cn } from '@/utils/cn'

export interface AiThinkingPanelProps {
  className: string
  memberName?: string | null
  pollingSeconds: number
  anonymizedContextSummary?: string | null
}

const PIPELINE_STEPS = [
  { id: 'anonymize', label: 'Ẩn danh dữ liệu & kiểm tra đồng ý AI', thresholdSec: 0 },
  { id: 'curriculum', label: 'Đối chiếu giáo trình chuẩn & thể trạng', thresholdSec: 1 },
  { id: 'compose', label: 'Tổng hợp bài tập & mức độ phù hợp', thresholdSec: 3 },
] as const

/**
 * Clean, minimal Beautiful UI inspired thinking & reasoning trace panel.
 */
export function AiThinkingPanel({
  className,
  memberName,
  pollingSeconds,
  anonymizedContextSummary,
}: AiThinkingPanelProps) {
  const [traceOpen, setTraceOpen] = useState(false)

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-[6px] border border-border-strong bg-bg-elevated p-6"
    >
      <BorderBeam durationSeconds={6} />

      <div className="relative z-10 flex flex-col gap-5">
        {/* Minimal single-row header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-brand-orange"
            />
            <h2 className="font-display text-[18px] font-bold uppercase tracking-wide text-text-primary">
              Đang tạo đề xuất bài tập
            </h2>
            {className && (
              <span className="truncate font-sans text-[13px] text-text-muted">
                · {className}
                {memberName ? ` — ${memberName}` : ''}
              </span>
            )}
          </div>

          <span className="inline-flex items-center gap-1 font-mono text-[12px] text-text-muted">
            <AnimatedNumber
              value={pollingSeconds}
              suffix="s"
              className="font-semibold text-brand-orange"
            />
          </span>
        </div>

        {/* Clean 3-step trace */}
        <div className="flex flex-col gap-2 border-y border-border-default py-4">
          {PIPELINE_STEPS.map((step, idx) => {
            const isDone = pollingSeconds >= (PIPELINE_STEPS[idx + 1]?.thresholdSec ?? 999)
            const isActive = !isDone && pollingSeconds >= step.thresholdSec
            return (
              <motion.div
                key={step.id}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.06 }}
                className="flex items-center gap-2.5 py-0.5"
              >
                {isDone ? (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-status-success"
                    aria-hidden="true"
                  />
                ) : isActive ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin text-brand-orange"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-border-strong"
                  />
                )}
                <span
                  className={cn(
                    'font-sans text-[13px] transition-colors',
                    isDone
                      ? 'text-text-secondary'
                      : isActive
                        ? 'font-medium text-text-primary'
                        : 'text-text-muted',
                  )}
                >
                  {step.label}
                </span>
              </motion.div>
            )
          })}
        </div>

        {/* Subtle 2-row draft skeleton */}
        <div aria-hidden="true" className="flex flex-col gap-2.5">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="flex flex-col gap-2 rounded-[6px] border border-border-default/70 bg-bg-surface/70 p-4"
            >
              <div className="h-3.5 w-2/5 animate-pulse rounded bg-bg-elevated" />
              <div className="flex gap-2">
                <div className="h-4 w-20 animate-pulse rounded bg-bg-elevated/80" />
                <div className="h-4 w-14 animate-pulse rounded bg-bg-elevated/80" />
              </div>
              <div className="h-3 w-4/5 animate-pulse rounded bg-bg-elevated/60" />
            </div>
          ))}
        </div>

        {/* Collapsible Anonymized Context Trace */}
        {anonymizedContextSummary && (
          <div className="overflow-hidden rounded-[6px] border border-border-default bg-bg-surface">
            <button
              type="button"
              onClick={() => setTraceOpen((prev) => !prev)}
              aria-expanded={traceOpen}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left font-sans text-[12px] font-medium text-text-secondary transition-colors hover:text-text-primary"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-status-success" aria-hidden="true" />
                <span>Ngữ cảnh ẩn danh đã gửi</span>
              </span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 text-text-muted transition-transform duration-200',
                  traceOpen && 'rotate-180',
                )}
                aria-hidden="true"
              />
            </button>
            <AnimatePresence initial={false}>
              {traceOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="border-t border-border-default px-3.5 py-3 font-sans text-[12px] leading-[1.55] text-text-muted">
                    {anonymizedContextSummary}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </motion.div>
  )
}

/**
 * Expandable Context/Source trace bar on completed recommendations.
 */
export function AiContextTrace({ summary }: { summary: string }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="overflow-hidden rounded-[6px] border border-border-default bg-bg-surface">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2 text-left font-sans text-[12px] text-text-secondary transition-colors hover:text-text-primary"
      >
        <span className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-status-success" aria-hidden="true" />
          <span className="font-semibold text-text-primary">Nguồn dữ liệu ẩn danh</span>
          {!expanded && <span className="truncate text-text-muted">· {summary}</span>}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-text-muted transition-transform duration-200',
            expanded && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-border-default px-3.5 py-2.5 font-sans text-[12px] leading-[1.55] text-text-muted">
              {summary}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
