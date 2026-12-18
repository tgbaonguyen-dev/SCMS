import { useListState } from '@/hooks/useListState'
import { useCallback, useMemo, useState, type FormEvent } from 'react'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { DEFAULT_PAGE_SIZE, lastPage, type ManagementResource } from '@/features/management/managementQuery'
import type { RowSort } from '@/components/management/PaginatedRows'
import type { ColumnSort, TableSortState } from '@/components/management/tableSort'
import type { PagedResult } from '@/types/api.types'
import { normalizeSearch } from '@/utils/normalizeSearch'

const ALL_PAGE_SIZE = 100
const MAX_PAGES = 50

/**
 * Local mode: the catalog is small enough to load completely. Search ignores case and Vietnamese
 * diacritics and sorting covers every record, not only the visible page. Server filters still apply.
 */
export interface LocalListOptions<T> {
  searchText: (row: T) => string
  sorts: readonly RowSort<T>[]
  /** Table header label -> its sort keys. Those headers sort the list; the select then only shows on phones. */
  columnSorts?: Readonly<Record<string, ColumnSort>>
  /** Filters the server cannot apply: they never refetch, `matches` applies them to the loaded rows. */
  clientKeys?: readonly string[]
  matches?: (row: T, filters: Record<string, string>) => boolean
}

type ListQuery<F> = F & { search: string; page: number; pageSize: number }

async function fetchEvery<T, F extends object>(
  fetchPage: (query: ListQuery<F>, signal: AbortSignal) => Promise<PagedResult<T>>,
  filters: F,
  signal: AbortSignal,
): Promise<T[]> {
  const base = { ...filters, search: '', pageSize: ALL_PAGE_SIZE } as ListQuery<F>
  const first = await fetchPage({ ...base, page: 1 }, signal)
  const pages = Math.min(Math.ceil(first.totalCount / ALL_PAGE_SIZE), MAX_PAGES)
  const rest = await Promise.all(
    Array.from({ length: Math.max(pages - 1, 0) }, (_, index) => fetchPage({ ...base, page: index + 2 }, signal)),
  )
  return [first, ...rest].flatMap((result) => result.items)
}

/**
 * Search, filters and paging for one catalog list. `fetchPage` must be stable.
 * Without `local` the server searches and pages. With `local` every record is loaded once per
 * server filter, then searched, sorted and paged in the browser.
 */
export function useCatalogList<T, F extends object>(
  fetchPage: (query: ListQuery<F>, signal: AbortSignal) => Promise<PagedResult<T>>,
  initialFilters: F,
  local?: LocalListOptions<T>,
) {
  const [initial] = useState(() => ({ ...initialFilters, search: '', page: 1, pageSize: DEFAULT_PAGE_SIZE }))
  const [query, setQuery] = useListState(initial)
  const [searchText, setSearchTextState] = useState(query.search)
  const [sortKey, setSortKey] = useState(local?.sorts[0]?.key ?? '')

  const filtersKey = useMemo(() => {
    const { search: _search, page: _page, pageSize: _pageSize, ...filters } = query
    for (const key of local?.clientKeys ?? []) delete (filters as Record<string, unknown>)[key]
    return JSON.stringify(filters)
  }, [query, local])
  const load = useCallback((signal: AbortSignal) => {
    if (!local) return fetchPage(query, signal)
    return fetchEvery(fetchPage, JSON.parse(filtersKey) as F, signal)
    // `query` and `local` are deliberately excluded in local mode: only server filters refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchPage, local ? filtersKey : query])
  const { resource: loaded, retry } = useManagementQuery<PagedResult<T> | T[]>(load)

  const everyRow = local && loaded.status === 'ready' ? (loaded.data as T[]) : undefined
  const visibleRows = useMemo(() => {
    if (!everyRow || !local) return undefined
    const needle = normalizeSearch(query.search)
    const bySearch = needle ? everyRow.filter((row) => normalizeSearch(local.searchText(row)).includes(needle)) : everyRow
    const matching = local.matches ? bySearch.filter((row) => local.matches?.(row, query as unknown as Record<string, string>)) : bySearch
    const sort = local.sorts.find((item) => item.key === sortKey)
    return sort ? [...matching].sort(sort.compare) : matching
  }, [everyRow, local, query, sortKey])

  const resource: ManagementResource<PagedResult<T>> = useMemo(() => {
    if (!local) return loaded as ManagementResource<PagedResult<T>>
    if (loaded.status !== 'ready') return loaded as ManagementResource<PagedResult<T>>
    const rows = visibleRows ?? []
    const offset = (query.page - 1) * query.pageSize
    return {
      status: 'ready',
      data: { items: rows.slice(offset, offset + query.pageSize), page: query.page, pageSize: query.pageSize, totalCount: rows.length },
    }
  }, [loaded, local, visibleRows, query.page, query.pageSize])
  const data = resource.status === 'ready' ? resource.data : undefined

  // Removing or refiltering the last row of a later page must not leave an empty page behind.
  // Adjusted during render: the new query immediately replaces this result with a loading one.
  const finalPage = data ? lastPage(data.totalCount, query.pageSize) : query.page
  if (query.page > finalPage) {
    setQuery((previous) => ({ ...previous, page: finalPage }))
  }

  const setSort = (key: string) => {
    setSortKey(key)
    setQuery((previous) => ({ ...previous, page: 1 }))
  }

  return {
    resource,
    data,
    query,
    reload: retry,
    searchText,
    setSearchText(value: string) {
      setSearchTextState(value)
      if (local) setQuery((previous) => ({ ...previous, search: value.trim(), page: 1 }))
    },
    sortKey,
    /** Props for the list toolbar's sort select (local mode only). */
    toolbarSort: local ? { value: sortKey, options: local.sorts, onChange: setSort, inHeaders: Boolean(local.columnSorts) } : undefined,
    /** Pass with `columnSorts` to ManagementTable so its headers sort the list (local mode only). */
    tableSort: local ? { value: sortKey, defaultKey: local.sorts[0]?.key ?? '', onChange: setSort } satisfies TableSortState : undefined,
    columnSorts: local?.columnSorts,
    isFiltered: JSON.stringify({ ...query, page: 1, pageSize: DEFAULT_PAGE_SIZE }) !== JSON.stringify(initial)
      || (Boolean(local) && sortKey !== (local?.sorts[0]?.key ?? '')),
    setFilter(filter: Partial<F>) {
      setQuery((previous) => ({ ...previous, ...filter, page: 1 }))
    },
    setPage(page: number) {
      setQuery((previous) => ({ ...previous, page }))
    },
    setPageSize(pageSize: number) {
      setQuery((previous) => ({ ...previous, page: 1, pageSize }))
    },
    submitSearch(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      if (!local) setQuery((previous) => ({ ...previous, search: searchText.trim(), page: 1 }))
    },
    clear() {
      setSearchTextState('')
      setSortKey(local?.sorts[0]?.key ?? '')
      setQuery((previous) => ({ ...initial, pageSize: previous.pageSize }))
    },
  }
}
