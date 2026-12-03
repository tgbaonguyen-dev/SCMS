/**
 * Shared REST API contract types matching docs/design/API-SPEC.md (Section 0).
 */

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
}

export interface PaginationQuery {
  page?: number
  pageSize?: number
}

export type QueryParamValue = string | number | boolean | undefined | null
