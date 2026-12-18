export interface ParsedDisplayStep {
  index: number
  title: string
  subtitle?: string
  dosageChips: string[]
  description?: string
  note?: string
  citation?: string
}

export interface ParsedDisplayContent {
  preamble: string[]
  steps: ParsedDisplayStep[]
}

export const DEFAULT_VISIBLE_STEPS = 4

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

export function parsePlanContentForDisplay(raw: string): ParsedDisplayContent {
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

const TIME_CHIP_RE = /^(\d+(?:[.,]\d+)?)\s*(phút|min|mins|giờ)$/i

/** Minutes a step takes, when it states a plain duration such as "10 phút". */
export function stepMinutes(step: ParsedDisplayStep): number {
  let total = 0
  for (const chip of step.dosageChips) {
    const match = chip.trim().match(TIME_CHIP_RE)
    if (!match) continue
    const value = Number(match[1].replace(',', '.'))
    total += /giờ/i.test(match[2]) ? value * 60 : value
  }
  return total
}

export type ChipKind = 'time' | 'volume' | 'intensity' | 'other'

export function chipKind(chip: string): ChipKind {
  if (/hiệp|\bsets?\b|\breps?\b|lần|vòng|lượt|[x×]/i.test(chip)) return 'volume'
  if (/phút|\bmins?\b|giây|\bsecs?\b|giờ/i.test(chip)) return 'time'
  if (/^(?:nhẹ|trung bình|cao)$/i.test(chip.trim())) return 'intensity'
  return 'other'
}

/** Headline numbers of a plan: how many exercises, and the total time when every step states one. */
export function summarizePlanContent(content: string | null | undefined) {
  const { steps } = parsePlanContentForDisplay(typeof content === 'string' ? content : '')
  const minutes = steps.map(stepMinutes)
  const total = minutes.reduce((sum, value) => sum + value, 0)
  return {
    exerciseCount: steps.length,
    totalMinutes: total > 0 ? Math.round(total) : undefined,
    /** True when each step has its own duration, so a running clock per step is meaningful. */
    fullyTimed: steps.length > 0 && minutes.every((value) => value > 0),
  }
}

