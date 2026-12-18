import { createContext, useContext } from 'react'

/**
 * How one column sorts: the sort option keys of the list for each direction. A column may offer only one direction
 * (for example "open tickets first"). `first` is the direction of the first click; dates usually start with `desc`.
 */
export interface ColumnSort {
  asc?: string
  desc?: string
  first?: 'asc' | 'desc'
}

/** The sort of a list as the table headers see it: the active option key, the default key, and how to change it. */
export interface TableSortState {
  value: string
  defaultKey: string
  onChange: (key: string) => void
}

/** Lets PaginatedRows hand its sort to the ManagementTable it renders, so the page does not wire it twice. */
export const TableSortContext = createContext<TableSortState | null>(null)

export function useTableSortContext(): TableSortState | null {
  return useContext(TableSortContext)
}

export function columnDirection(column: ColumnSort, value: string): 'asc' | 'desc' | null {
  if (column.asc && column.asc === value) return 'asc'
  if (column.desc && column.desc === value) return 'desc'
  return null
}

/**
 * The key a click on the column header selects: first direction, then the other one, then back to the default
 * order of the list (unless the default is this column, in which case the two directions alternate).
 */
export function nextColumnSort(column: ColumnSort, state: TableSortState): string {
  const first = column.first ?? (column.asc ? 'asc' : 'desc')
  const firstKey = (first === 'asc' ? column.asc : column.desc) ?? column.asc ?? column.desc ?? state.defaultKey
  const secondKey = (first === 'asc' ? column.desc : column.asc) ?? null
  const current = columnDirection(column, state.value)
  if (current === null) return firstKey
  const onFirst = state.value === firstKey
  if (onFirst && secondKey) return secondKey
  const defaultIsColumn = columnDirection(column, state.defaultKey) !== null
  if (defaultIsColumn) return secondKey && onFirst ? secondKey : firstKey
  return state.defaultKey
}
