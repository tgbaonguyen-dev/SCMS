/** Colour legend and period totals under a schedule calendar. */
export function CalendarLegend({ items, summary }: {
  items: { color: string; label: string }[]
  summary: string
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-border-default bg-bg-surface px-4 py-2.5 text-xs">
      <ul aria-label="Chú giải màu" className="flex flex-wrap gap-x-4 gap-y-1 text-text-secondary">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.label}
          </li>
        ))}
      </ul>
      <p className="text-text-muted">{summary}</p>
    </div>
  )
}
