import { useMemo, useState, type ReactNode } from 'react'
import { ManagementPagination } from './ManagementTable'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'
import { SearchField, SortControl } from './ToolbarControls'
import { DEFAULT_PAGE_SIZE, lastPage } from '@/features/management/managementQuery'
import { TableSortContext } from './tableSort'
import { normalizeSearch } from '@/utils/normalizeSearch'

export interface RowSort<T> {
  key: string
  label: string
  compare: (a: T, b: T) => number
}

/** Use with complete collections. Server-paged tables render ManagementPagination directly. */
export function PaginatedRows<T>({
  rows: sourceRows,
  resetKey,
  fixedPageSize,
  paginate = true,
  onPageChange,
  searchText,
  searchLabel = 'Tìm trong bảng',
  searchPlaceholder = 'Tìm kiếm (không cần gõ dấu)…',
  sorts,
  sortInHeaders = false,
  toolbarExtra,
  toolbarFrame = false,
  extraFiltered = false,
  onClear,
  children,
}: {
  rows: readonly T[]
  resetKey?: string | number
  fixedPageSize?: number
  /** False shows every row on one page with no pagination; use it when the table scrolls inside a dialog. */
  paginate?: boolean
  onPageChange?: () => void
  /** Text a row is searched by. Matching ignores case and Vietnamese diacritics. Enables the search box. */
  searchText?: (row: T) => string
  searchLabel?: string
  searchPlaceholder?: string
  /** The first sort is the default. A select appears when there are two or more. */
  sorts?: readonly RowSort<T>[]
  /** The table headers sort the list (ManagementTable columnSorts), so the select is only shown on phones. */
  sortInHeaders?: boolean
  /** Extra filters (use ToolbarField) on their own line under the search box and the sort select. */
  toolbarExtra?: ReactNode
  /** Draws the toolbar as the card of ListToolbar. Leave it off when the list already sits inside a card. */
  toolbarFrame?: boolean
  /** True while the extra filters hold a value, so "Xóa bộ lọc" is enabled. */
  extraFiltered?: boolean
  /** Resets the extra filters. The search text and the sort are reset by the list itself. */
  onClear?: () => void
  /** A second parameter receives the pagination so a table can render it as its own footer. */
  children: (visible: readonly T[], pagination: ReactNode) => ReactNode
}) {
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState(sorts?.[0]?.key ?? '')
  const pageSize = paginate ? (fixedPageSize ?? DEFAULT_PAGE_SIZE) : Number.MAX_SAFE_INTEGER
  const viewKey = `${resetKey ?? ''}|${query}|${sortKey}`
  const [previousKey, setPreviousKey] = useState(viewKey)
  const changed = previousKey !== viewKey
  const rows = useMemo(() => {
    const needle = normalizeSearch(query)
    const matching = searchText && needle
      ? sourceRows.filter((row) => normalizeSearch(searchText(row)).includes(needle))
      : sourceRows
    const sort = sorts?.find((item) => item.key === sortKey)
    return sort ? [...matching].sort(sort.compare) : matching
  }, [sourceRows, query, searchText, sortKey, sorts])
  const current = changed ? 1 : Math.min(page, lastPage(rows.length, pageSize))
  if (changed) setPreviousKey(viewKey)
  if (current !== page) setPage(current)
  const offset = (current - 1) * pageSize
  const pagination = paginate && rows.length > 0 && (
    <ManagementPagination page={current} pageSize={pageSize} totalCount={rows.length} onPage={(nextPage) => {
      setPage(nextPage)
      onPageChange?.()
    }} />
  )

  const sortState = useMemo(() => (sorts && sorts.length > 1
    ? { value: sortKey, defaultKey: sorts[0].key, onChange: setSortKey }
    : null), [sortKey, sorts])
  const inlineFooter = children.length > 1
  const showSort = Boolean(sorts && sorts.length > 1)
  const hasTools = Boolean(searchText) || showSort
  const isFiltered = query !== '' || extraFiltered || (showSort && sortKey !== sorts![0].key)
  const meta = (
    <div className="ml-auto flex shrink-0 items-center gap-3 self-end">
      <p aria-live="polite" className="whitespace-nowrap text-sm tabular-nums text-text-secondary">{rows.length} kết quả</p>
      <Button variant="ghost" disabled={!isFiltered} onClick={() => {
        setQuery('')
        setSortKey(sorts?.[0]?.key ?? '')
        onClear?.()
      }}>Xóa bộ lọc</Button>
    </div>
  )
  return (
    <>
      {hasTools && (
        <form role="search" onSubmit={(event) => event.preventDefault()}
          className={cn('mb-3 flex min-w-0 flex-col gap-3', toolbarFrame && 'rounded-xl border border-border-default bg-bg-card p-3.5 backdrop-blur-md')}>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            {searchText && <SearchField label={searchLabel} placeholder={searchPlaceholder} value={query} onChange={setQuery} />}
            {showSort && <SortControl value={sortKey} options={sorts!} onChange={setSortKey}
              className={sortInHeaders ? 'sm:hidden' : undefined} />}
            {!toolbarExtra && meta}
          </div>
          {toolbarExtra && (
            <div className="flex min-w-0 flex-wrap items-end gap-x-4 gap-y-3 border-t border-white/[0.06] pt-3">
              {toolbarExtra}
              {meta}
            </div>
          )}
        </form>
      )}
      <TableSortContext.Provider value={sortState}>
        {children(rows.slice(offset, offset + pageSize), pagination)}
      </TableSortContext.Provider>
      {!inlineFooter && pagination}
    </>
  )
}
