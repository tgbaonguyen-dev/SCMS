import type { ReactNode } from 'react'
import { ArrowUpDown, Search, X } from 'lucide-react'
import { Select } from '@/components/ui/Select'
import { cn } from '@/utils/cn'
import { managementControl } from './managementPresentation'

/** Search box with a magnifier and a button that clears the text. Matching itself is done by the list. */
export function SearchField({ label, placeholder, value, onChange, testId, maxLength = 150 }: {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  testId?: string
  maxLength?: number
}) {
  return (
    <div className="relative flex min-w-0 grow basis-[260px]">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={placeholder} maxLength={maxLength} data-testid={testId}
        autoComplete="off" spellCheck={false} enterKeyHint="search"
        className={`${managementControl} w-full pl-9 pr-9 [&::-webkit-search-cancel-button]:appearance-none`} value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Escape' && value) { event.preventDefault(); onChange('') } }} />
      {value && (
        <button type="button" aria-label="Xóa nội dung tìm kiếm" onClick={() => onChange('')}
          className="absolute right-1.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-text-muted transition-colors hover:bg-white/[0.08] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-orange">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

/** The sort select with a visible "Sắp xếp" label, so it reads as its own control. */
export function SortControl({ value, options, onChange, label = 'Sắp xếp', className }: {
  /** Accessible name; defaults to the visible "Sắp xếp". */
  label?: string
  className?: string
  value: string
  options: readonly { key: string; label: string }[]
  onChange: (key: string) => void
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2 max-sm:basis-full', className)}>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-text-muted">
        <ArrowUpDown className="size-3.5" aria-hidden="true" />
        Sắp xếp
      </span>
      <Select aria-label={label} className={`${managementControl} min-w-44 max-sm:grow`} value={value} onValueChange={onChange}>
        {options.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
      </Select>
    </div>
  )
}

/** One filter of a toolbar: a visible name above its control, so no filter has to be guessed from its value. */
export function ToolbarField({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-[9.5rem] grow flex-col gap-1', className)}>
      <span className="text-xs font-medium text-text-muted">{label}</span>
      {children}
    </div>
  )
}
