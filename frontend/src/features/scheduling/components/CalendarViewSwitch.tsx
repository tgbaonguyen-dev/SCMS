/** Segmented switch between calendar views (day, week, month, list...). */
export function CalendarViewSwitch<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label}
      className="inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-border-strong bg-bg-surface p-1">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button key={option.value} type="button" aria-pressed={active} onClick={() => onChange(option.value)}
            className={`min-h-8 cursor-pointer whitespace-nowrap rounded-md px-3.5 py-1 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-orange ${
              active
                ? 'bg-brand-orange text-text-inverse'
                : 'text-text-secondary hover:bg-white/[0.06] hover:text-text-primary'
            }`}>
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
