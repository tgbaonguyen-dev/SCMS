/**
 * Renders a training plan's text content in a structured, scannable layout:
 * - Section headers (lines ending with ":" or starting with "#")
 * - Structured exercise items with sequence number, bold exercise name,
 *   extracted duration/sets/reps badge, and airy instruction text
 * - Separated muted reference/source block for "Nguồn tham khảo" / "Tham khảo" lines
 */

const DURATION_OR_SETS_RE =
  /(\d+\s*(?:hiệp|set|vòng|lần|reps?|phút|giây|s|m|km)(?:\s*[x×]\s*\d+\s*(?:hiệp|set|vòng|lần|reps?|phút|giây|s|m|km)?)?)/i

interface ParsedExercise {
  title: string
  badge?: string
  detail?: string
}

function parseExerciseLine(raw: string): ParsedExercise {
  const cleaned = raw.trim()

  // Split title and description by " — ", " – ", or ": "
  const splitMatch = cleaned.match(/^(.+?)(?:\s+[—–-]\s+|:\s+)(.+)$/)
  let titlePart = splitMatch ? splitMatch[1].trim() : cleaned
  let detailPart = splitMatch ? splitMatch[2].trim() : undefined

  // Extract parenthetical sets/duration like "(3 hiệp x 12 lần)" or "(10 phút)"
  let badge: string | undefined
  const parenMatch = titlePart.match(/\(([^)]+)\)\s*$/)
  if (parenMatch && DURATION_OR_SETS_RE.test(parenMatch[1])) {
    badge = parenMatch[1].trim()
    titlePart = titlePart.slice(0, parenMatch.index).trim()
  } else {
    const inlineMatch = titlePart.match(DURATION_OR_SETS_RE)
    if (inlineMatch) {
      badge = inlineMatch[1].trim()
      const withoutBadge = titlePart.replace(inlineMatch[0], '').replace(/\s{2,}/g, ' ').trim()
      if (withoutBadge.length >= 4) {
        titlePart = withoutBadge.replace(/[,:-]+$/, '').trim()
      }
    } else if (detailPart) {
      const detailMatch = detailPart.match(DURATION_OR_SETS_RE)
      if (detailMatch) {
        badge = detailMatch[1].trim()
      }
    }
  }

  return { title: titlePart, badge, detail: detailPart }
}

export function TrainingPlanContent({ content }: { content: string }) {
  const trimmed = content.trim()
  if (!trimmed) {
    return <p className="font-sans text-[13px] text-text-muted">Chưa có nội dung bài tập.</p>
  }

  const rawLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  // If the entire plan is a single line with " · " separators, split into structured exercise items
  const normalizedLines =
    rawLines.length === 1 && rawLines[0].includes(' · ')
      ? rawLines[0]
          .split(' · ')
          .map((item) => `- ${item.trim()}`)
          .filter((item) => item.length > 2)
      : rawLines

  const blocks: Array<
    | { kind: 'heading'; text: string }
    | { kind: 'exercises'; items: ParsedExercise[] }
    | { kind: 'paragraph'; text: string }
  > = []
  const references: string[] = []

  let currentExercises: ParsedExercise[] = []
  const flushExercises = () => {
    if (currentExercises.length > 0) {
      blocks.push({ kind: 'exercises', items: currentExercises })
      currentExercises = []
    }
  }

  for (const line of normalizedLines) {
    if (/^(?:nguồn tham khảo|tham khảo|nguồn|source)\s*:/i.test(line)) {
      flushExercises()
      references.push(line.replace(/^(?:nguồn tham khảo|tham khảo|nguồn|source)\s*:\s*/i, '').trim())
      continue
    }

    const bulletMatch = line.match(/^(?:[-•*]|(?:\d+[.)]))\s+(.+)$/)
    if (bulletMatch) {
      currentExercises.push(parseExerciseLine(bulletMatch[1]))
      continue
    }

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/)
    if (headingMatch) {
      flushExercises()
      blocks.push({ kind: 'heading', text: headingMatch[1].trim() })
      continue
    }

    if (line.endsWith(':') && line.length <= 80) {
      flushExercises()
      blocks.push({ kind: 'heading', text: line.slice(0, -1).trim() })
      continue
    }

    flushExercises()
    blocks.push({ kind: 'paragraph', text: line })
  }
  flushExercises()

  let exerciseCounter = 0

  return (
    <div className="flex flex-col gap-3 font-sans text-[13px] leading-[1.65] text-text-secondary">
      {blocks.map((block, idx) => {
        if (block.kind === 'heading') {
          return (
            <h4
              key={idx}
              className="mt-1 font-sans text-[12px] font-semibold tracking-[0.36px] text-brand-orange uppercase first:mt-0"
            >
              {block.text}
            </h4>
          )
        }
        if (block.kind === 'exercises') {
          return (
            <ol key={idx} className="flex flex-col gap-2.5">
              {block.items.map((item, itemIdx) => {
                exerciseCounter += 1
                const seqLabel = String(exerciseCounter).padStart(2, '0')
                return (
                  <li
                    key={itemIdx}
                    className="flex items-start gap-3 rounded-[4px] border border-border-subtle/70 bg-[#141312] px-3.5 py-2.5"
                  >
                    <span className="mt-0.5 inline-flex h-[22px] min-w-[24px] shrink-0 items-center justify-center rounded-[3px] bg-brand-orange/15 px-1.5 font-mono text-[11px] font-bold text-brand-orange">
                      {seqLabel}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-sans text-[13px] font-semibold text-text-primary">
                          {item.title}
                        </span>
                        {item.badge && (
                          <span className="rounded-full border border-brand-orange/35 bg-brand-orange/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-orange">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      {item.detail && (
                        <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
                          {item.detail}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          )
        }
        return (
          <p key={idx} className="whitespace-pre-line leading-[1.65] text-text-secondary">
            {block.text}
          </p>
        )
      })}

      {references.length > 0 && (
        <div className="mt-1 border-t border-border-divider pt-2.5 font-sans text-[11px] leading-[1.55] text-text-muted">
          <span className="font-semibold uppercase tracking-[0.36px]">Nguồn tham khảo: </span>
          <span>{references.join(' · ')}</span>
        </div>
      )}
    </div>
  )
}
