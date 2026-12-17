import { useListState } from '@/hooks/useListState'
import { useCallback, useState, type FormEvent } from 'react'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import type { PagedResult } from '@/types/api.types'

/** Server-side search, filters and paging for one catalog list. `fetchPage` must be stable. */
export function useCatalogList<T, F extends object>(
  fetchPage: (query: F & { search: string; page: number }, signal: AbortSignal) => Promise<PagedResult<T>>,
  initialFilters: F,
) {
  const [initial] = useState(() => ({ ...initialFilters, search: '', page: 1 }))
  const [query, setQuery] = useListState(initial)
  const [searchText, setSearchText] = useState(query.search)
  const load = useCallback((signal: AbortSignal) => fetchPage(query, signal), [fetchPage, query])
  const { resource, retry } = useManagementQuery(load)
  const data = resource.status === 'ready' ? resource.data : undefined

  // Removing or refiltering the last row of a later page must not leave an empty page behind.
  // Adjusted during render: the new query immediately replaces this result with a loading one.
  if (data && !data.items.length && query.page > 1) {
    setQuery((previous) => ({ ...previous, page: previous.page - 1 }))
  }

  return {
    resource,
    data,
    query,
    reload: retry,
    searchText,
    setSearchText,
    isFiltered: JSON.stringify({ ...query, page: 1 }) !== JSON.stringify(initial),
    setFilter(filter: Partial<F>) {
      setQuery((previous) => ({ ...previous, ...filter, page: 1 }))
    },
    setPage(page: number) {
      setQuery((previous) => ({ ...previous, page }))
    },
    submitSearch(event: FormEvent<HTMLFormElement>) {
      event.preventDefault()
      setQuery((previous) => ({ ...previous, search: searchText.trim(), page: 1 }))
    },
    clear() {
      setSearchText('')
      setQuery(initial)
    },
  }
}
