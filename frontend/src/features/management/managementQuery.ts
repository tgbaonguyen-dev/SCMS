export type ManagementResource<T> =
  | { status: 'unavailable' | 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }

export const MANAGEMENT_PAGE_SIZE = 5
export const DEFAULT_PAGE_SIZE = 10
export const PAGE_SIZES = [10, 20, 50] as const

export function lastPage(totalCount: number, pageSize: number): number {
  return Math.max(1, Math.ceil(totalCount / pageSize))
}

export function managementRecordPath(path: string, id: number) {
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    throw new TypeError('Mã bản ghi không hợp lệ.')
  }
  return `${path}/${id}`
}
