import type { FormEvent, ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { SearchField, SortControl } from './ToolbarControls'

export interface ToolbarSort {
  value: string
  options: readonly { key: string; label: string }[]
  onChange: (key: string) => void
  /** Accessible name of the select when "Sắp xếp" is too generic for the page. */
  label?: string
  /** The table headers sort the list, so the select is only shown on phones, where columns are hidden. */
  inHeaders?: boolean
}

/**
 * Search, filters and sort of one list, in one panel (one form, so Enter applies everything):
 *   1. search (with a clear button; Escape clears it) and the sort select, always the top line;
 *   1b. optional `tabs` (a view switch such as Orders / Receipts) right under it;
 *   2. the filters, each under its own visible name (see ToolbarField);
 *   3. an inline `error` for an invalid combination, e.g. a date range that ends before it starts.
 * The filters grow to fill their line, and the result count with "Xóa bộ lọc" (disabled while nothing is
 * filtered) ends the last filter line, so no line is left half empty. Without filters they end the first line.
 * `instant` lists search while typing (no submit button); server-searched lists keep the submit button,
 * which applies the search and every filter at once.
 */
export function ListToolbar({
  label, placeholder, searchText, onSearchText, onSubmit, onClear, children, sort, instant = false,
  isFiltered, resultCount, tabs, error, submitLabel = 'Tìm', submitDisabled,
  searchTestId, submitTestId, clearTestId, searchMaxLength, noSearch = false,
}: {
  label: string
  placeholder: string
  searchText: string
  onSearchText: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClear: () => void
  children?: ReactNode
  sort?: ToolbarSort
  instant?: boolean
  /** False disables "Xóa bộ lọc". Unset keeps it enabled. */
  isFiltered?: boolean
  /** Records that match the search and filters, shown next to the clear button. */
  resultCount?: number
  tabs?: ReactNode
  /** Why the current filters cannot be applied. Shown under the filters; the submit button is not blocked by it. */
  error?: string | null
  submitLabel?: string
  submitDisabled?: boolean
  searchTestId?: string
  submitTestId?: string
  clearTestId?: string
  /** Longest search text the server accepts. */
  searchMaxLength?: number
  /** For lists the server cannot search: only the sort and the filters are shown. */
  noSearch?: boolean
}) {
  const showSort = sort && sort.options.length > 1
  const hasTopRow = !noSearch || Boolean(showSort)
  const meta = (
    <div className="ml-auto flex shrink-0 items-center gap-3 self-end">
      <p aria-live="polite" className="whitespace-nowrap text-sm tabular-nums text-text-secondary">
        {resultCount === undefined ? '' : `${resultCount} kết quả`}
      </p>
      <Button variant="ghost" onClick={onClear} disabled={isFiltered === false} data-testid={clearTestId}>Xóa bộ lọc</Button>
    </div>
  )
  return (
    <form
      onSubmit={(event) => { event.preventDefault(); onSubmit(event) }}
      role="search"
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-default bg-bg-card p-3.5 backdrop-blur-md"
    >
      {(hasTopRow || !children) && <div className="flex min-w-0 flex-wrap items-center gap-3">
        {!noSearch && (
          <div className="flex min-w-0 grow basis-[280px] gap-2">
            <SearchField label={label} placeholder={placeholder} value={searchText} onChange={onSearchText} testId={searchTestId} maxLength={searchMaxLength} />
            {!instant && <Button type="submit" variant="secondary" disabled={submitDisabled} data-testid={submitTestId}>{submitLabel}</Button>}
          </div>
        )}
        {showSort && <SortControl value={sort.value} options={sort.options} onChange={sort.onChange} label={sort.label}
          className={sort.inHeaders ? 'sm:hidden' : undefined} />}
        {!children && meta}
      </div>}
      {tabs && <div className={hasTopRow || !children ? 'border-t border-white/[0.06] pt-3' : ''}>{tabs}</div>}
      {children && (
        <div className={`flex min-w-0 flex-wrap items-end gap-x-4 gap-y-3 ${hasTopRow || tabs ? 'border-t border-white/[0.06] pt-3' : ''}`}>
          {children}
          {meta}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-status-danger">{error}</p>}
    </form>
  )
}
