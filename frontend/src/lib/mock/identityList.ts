import type { PagedResult } from '@/lib/http/pagedResult'

export function paginateMock<T>(items: T[], page: number, pageSize: number): PagedResult<T> {
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), page, pageSize, totalCount: items.length }
}

export function matchesSearch(search: string, fields: (string | undefined)[]) {
  const query = search.trim().toLocaleLowerCase('vi')
  return fields.some((field) => field?.toLocaleLowerCase('vi').includes(query))
}
