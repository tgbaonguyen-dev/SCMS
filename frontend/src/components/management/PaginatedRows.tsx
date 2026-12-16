import { useState, type ReactNode } from 'react'
import { ManagementPagination } from './ManagementTable'
import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'

/** For tables that receive all rows at once. API-paged tables use ManagementPagination directly. */
export function PaginatedRows<T>({
  rows,
  hideSinglePage = false,
  children,
}: {
  rows: readonly T[]
  hideSinglePage?: boolean
  children: (visible: readonly T[]) => ReactNode
}) {
  const [page, setPage] = useState(1)
  const lastPage = Math.max(1, Math.ceil(rows.length / MANAGEMENT_PAGE_SIZE))
  const current = Math.min(page, lastPage)
  if (current !== page) setPage(current)
  const offset = (current - 1) * MANAGEMENT_PAGE_SIZE
  const showPagination = rows.length > 0 && (!hideSinglePage || lastPage > 1)

  return (
    <>
      {children(rows.slice(offset, offset + MANAGEMENT_PAGE_SIZE))}
      {showPagination && (
        <ManagementPagination page={current} totalCount={rows.length} onPage={setPage} />
      )}
    </>
  )
}
