export const pageSize = 20

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  totalCount: number
}
