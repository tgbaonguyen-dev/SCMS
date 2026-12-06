/**
 * Renders a training plan's text content in a structured, scannable layout:
 * - Preserves paragraphs and explicit line breaks
 * - Highlights section headers (lines ending with ":" or starting with "#")
 * - Turns bulleted/numbered lines or " · "-delimited exercise strings into clean list items
 */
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
    | { kind: 'list'; items: string[] }
    | { kind: 'paragraph'; text: string }
  > = []

  let currentList: string[] = []
  const flushList = () => {
    if (currentList.length > 0) {
      blocks.push({ kind: 'list', items: currentList })
      currentList = []
    }
  }

  for (const line of normalizedLines) {
    const bulletMatch = line.match(/^(?:[-•*]|(?:\d+[.)]))\s+(.+)$/)
    if (bulletMatch) {
      currentList.push(bulletMatch[1].trim())
      continue
    }

    const headingMatch = line.match(/^#{1,3}\s+(.+)$/)
    if (headingMatch) {
      flushList()
      blocks.push({ kind: 'heading', text: headingMatch[1].trim() })
      continue
    }

    if (line.endsWith(':') && line.length <= 80) {
      flushList()
      blocks.push({ kind: 'heading', text: line.slice(0, -1).trim() })
      continue
    }

    flushList()
    blocks.push({ kind: 'paragraph', text: line })
  }
  flushList()

  return (
    <div className="flex flex-col gap-2.5 font-sans text-[13px] leading-[1.6] text-text-secondary">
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
        if (block.kind === 'list') {
          return (
            <ul key={idx} className="flex flex-col gap-1.5 pl-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2">
                  <span className="mt-[7px] h-[5px] w-[5px] shrink-0 rounded-full bg-brand-orange" />
                  <span className="text-text-secondary">{item}</span>
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={idx} className="whitespace-pre-line text-text-secondary">
            {block.text}
          </p>
        )
      })}
    </div>
  )
}
