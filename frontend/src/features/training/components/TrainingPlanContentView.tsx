import { useMemo, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

interface ParsedDisplayStep {
  index: number
  title: string
  subtitle?: string
  dosageChips: string[]
  description?: string
  note?: string
  citation?: string
}

interface ParsedDisplayContent {
  preamble: string[]
  steps: ParsedDisplayStep[]
}

const DEFAULT_VISIBLE_STEPS = 4

const DOSAGE_PAREN_RE =
  /^(?:\d+(?:[.,]\d+)?\s*(?:hiệp|set|sets|lần|rep|reps|giây|sec|secs|phút|min|mins|giờ|m|km|vòng|lượt|buổi|tuần)\b|\d+\s*[x×]\s*\d+|(?:nhẹ|trung bình|cao)$)/i

const CITATION_KEYWORD_RE =
  /\b(?:Guide|Coaching|Manual|Handbook|Olympics|Swimming|ACSM|NSCA|FINA|FIFA|WHO|Foundation|Association|Institute|Protocol|Edition|Chapter|Ngu[ồo]n|Source|Ref\.)\b/i

const TRAILING_DOSAGE_RE =
  /\s+(\d+(?:\s*[x×]\s*\d+(?:\s*(?:m|km|lần|giây|phút|hiệp|vòng|rep|reps))?|\s*(?:hiệp|set|sets|lần|rep|reps|giây|phút|vòng|lượt|m|km)(?:\s*[x×]\s*\d+(?:\s*(?:lần|giây|phút|m|rep|reps))?)?))\s*$/i

function extractTrailingCitation(text: string): { body: string; citation?: string } {
  const match = text.match(/^(.*\S)\s+\(([^()]{12,})\)\s*\.?\s*$/)
  if (!match) return { body: text }
  const candidate = match[2].trim()
  if (DOSAGE_PAREN_RE.test(candidate)) return { body: text }
  const looksLikeCitation =
    CITATION_KEYWORD_RE.test(candidate) ||
    (candidate.length >= 26 && /^[A-ZÀ-Ỹ]/.test(candidate) && /\s[-–—,:]\s/.test(candidate))
  if (!looksLikeCitation) return { body: text }
  return { body: match[1].trim(), citation: candidate }
}

function isMetadataTokenList(text: string): boolean {
  if (text.includes('. ')) return false
  const parts = text
    .split(/\s*[·•|]\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length === 0 || parts.length > 4) return false
  if (parts.some((p) => p.length > 28)) return false
  return parts.some(
    (p) =>
      DOSAGE_PAREN_RE.test(p) ||
      /\d+\s*(?:hiệp|set|lần|rep|phút|giây|vòng|lượt|m|km)\b/i.test(p) ||
      /^(?:nhẹ|trung bình|cao)$/i.test(p),
  )
}

function parseSingleDisplayStep(rawLine: string, fallbackIndex: number): ParsedDisplayStep {
  const { body: withoutCitation, citation } = extractTrailingCitation(rawLine.trim())

  // Split header and instruction body on em-dash, en-dash, spaced hyphen, or colon.
  let headerPart = withoutCitation
  let descriptionPart: string | undefined
  const dosageChips: string[] = []

  const sepMatch =
    withoutCitation.match(/^(.*?)\s+[—–-]\s+(.+)$/) ??
    withoutCitation.match(/^([^:]{2,120}?):\s+(.+)$/)

  if (sepMatch) {
    headerPart = sepMatch[1].trim()
    const rhs = sepMatch[2].trim()
    if (isMetadataTokenList(rhs)) {
      const tokens = rhs
        .split(/\s*[·•|]\s*/)
        .map((t) => t.trim())
        .filter(Boolean)
      dosageChips.push(...tokens)
    } else if (rhs) {
      descriptionPart = rhs
    }
  }

  // Extract parentheticals from headerPart (dosage/volume chips + optional secondary subtitle).
  let subtitle: string | undefined
  const nonDosageParens: string[] = []
  let cleanedTitle = headerPart.replace(/\s*\(([^()]+)\)/g, (fullMatch, inner: string) => {
    const trimmed = inner.trim()
    if (DOSAGE_PAREN_RE.test(trimmed)) {
      dosageChips.push(trimmed)
      return ''
    }
    nonDosageParens.push(trimmed)
    return fullMatch
  })

  if (nonDosageParens.length > 0) {
    const lastParen = nonDosageParens[nonDosageParens.length - 1]
    const trailingParenRe = new RegExp(
      `\\s*\\(${lastParen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)\\s*$`,
    )
    const stripped = cleanedTitle.replace(trailingParenRe, '').trim()
    if (stripped.length >= 2) {
      subtitle = lastParen
      cleanedTitle = stripped
    }
  }

  cleanedTitle = cleanedTitle.replace(/\s{2,}/g, ' ').trim()

  // Extract unparenthesized trailing dosage (e.g. "Khởi động trên cạn 10 phút", "Đập chân 4x25m").
  if (dosageChips.length === 0) {
    const trailingDosage = cleanedTitle.match(TRAILING_DOSAGE_RE)
    if (trailingDosage) {
      const candidateTitle = cleanedTitle.slice(0, trailingDosage.index).trim()
      if (candidateTitle.length >= 4) {
        dosageChips.push(trailingDosage[1].trim())
        cleanedTitle = candidateTitle
      }
    }
  }

  return {
    index: fallbackIndex,
    title: cleanedTitle || withoutCitation,
    subtitle,
    dosageChips,
    description: descriptionPart,
    citation,
  }
}

function parsePlanContentForDisplay(raw: string): ParsedDisplayContent {
  const lines = raw.split(/\r?\n/)
  const preamble: string[] = []
  const steps: ParsedDisplayStep[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    const numberedMatch =
      trimmed.match(/^(\d+)\s*[.)]\s+(.+)$/) ?? trimmed.match(/^Bước\s+(\d+)\s*[:.-]\s*(.+)$/i)
    const bulletMatch = !numberedMatch ? trimmed.match(/^[-•*]\s+(.+)$/) : null

    if (numberedMatch) {
      const stepNo = Number(numberedMatch[1]) || steps.length + 1
      steps.push(parseSingleDisplayStep(numberedMatch[2], stepNo))
      continue
    }

    if (bulletMatch) {
      steps.push(parseSingleDisplayStep(bulletMatch[1], steps.length + 1))
      continue
    }

    if (steps.length === 0) {
      preamble.push(trimmed)
      continue
    }

    const current = steps[steps.length - 1]
    const noteMatch = trimmed.match(/^(?:Lưu ý|Ghi chú)\s*:\s*(.+)$/i)
    if (noteMatch) {
      const noteText = noteMatch[1].trim()
      current.note = current.note ? `${current.note} ${noteText}` : noteText
      continue
    }

    const { body, citation } = extractTrailingCitation(trimmed)
    if (citation && !current.citation) {
      current.citation = citation
    }
    if (body) {
      current.description = current.description ? `${current.description} ${body}` : body
    }
  }

  return { preamble, steps }
}

export interface TrainingPlanContentViewProps {
  content: string | null | undefined
  compact?: boolean
}

export function TrainingPlanContentView({
  content,
  compact = false,
}: TrainingPlanContentViewProps) {
  const safeContent = typeof content === 'string' ? content : ''
  const [expanded, setExpanded] = useState(false)
  const parsed = useMemo(() => parsePlanContentForDisplay(safeContent), [safeContent])

  if (parsed.steps.length === 0) {
    return (
      <div
        className={[
          'rounded-xl border border-white/[0.07] bg-[#0b0d12]/80 font-sans text-text-secondary whitespace-pre-line',
          compact
            ? 'px-3.5 py-2.5 text-[12px] leading-[1.65]'
            : 'px-4 py-3.5 text-[13px] leading-[1.7]',
        ].join(' ')}
      >
        {safeContent.trim() || 'Chưa có nội dung chi tiết.'}
      </div>
    )
  }

  const hasOverflow = parsed.steps.length > DEFAULT_VISIBLE_STEPS
  const visibleSteps =
    hasOverflow && !expanded ? parsed.steps.slice(0, DEFAULT_VISIBLE_STEPS) : parsed.steps

  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0b0d12]/80">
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
                className="mt-0.5 inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md border border-[#ff7a00]/25 bg-[#ff7a00]/10 px-1.5 font-display text-[11px] font-bold tabular-nums text-[#ff7a00]"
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
                      className="inline-flex items-center rounded-md border border-brand-orange/25 bg-brand-orange/10 px-2 py-0.5 font-sans text-[11px] font-medium tabular-nums text-amber-300"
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
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-white/[0.06] bg-white/[0.02] px-4 py-2.5 font-sans text-[12px] font-medium text-text-secondary transition-colors hover:bg-white/[0.04] hover:text-[#ff7a00]"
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
