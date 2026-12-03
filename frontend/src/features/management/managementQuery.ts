export type ManagementResource<T> =
  | { status: 'unavailable' | 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }

export const MANAGEMENT_PAGE_SIZE = 20

export function managementRecordPath(path: string, id: number) {
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    throw new TypeError('Mã bản ghi không hợp lệ.')
  }
  return `${path}/${id}`
}
