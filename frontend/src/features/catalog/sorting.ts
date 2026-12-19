import type { RowSort } from '@/components/management/PaginatedRows'

const collator = new Intl.Collator('vi', { sensitivity: 'base', numeric: true })

/** Sort by text, Vietnamese collation. `dir` 'desc' reverses it. */
export function textSort<T>(key: string, label: string, get: (row: T) => string | null | undefined, dir: 'asc' | 'desc' = 'asc'): RowSort<T> {
  const sign = dir === 'asc' ? 1 : -1
  return { key, label, compare: (a, b) => sign * collator.compare(get(a) ?? '', get(b) ?? '') }
}

/** Sort by number. Missing values go last in both directions. */
export function numberSort<T>(key: string, label: string, get: (row: T) => number | null | undefined, dir: 'asc' | 'desc' = 'asc'): RowSort<T> {
  const sign = dir === 'asc' ? 1 : -1
  return {
    key, label,
    compare: (a, b) => {
      const left = get(a)
      const right = get(b)
      if (left == null && right == null) return 0
      if (left == null) return 1
      if (right == null) return -1
      return sign * (left - right)
    },
  }
}

/** Sort by ISO date or date-time string. */
export function dateSort<T>(key: string, label: string, get: (row: T) => string | null | undefined, dir: 'asc' | 'desc' = 'desc'): RowSort<T> {
  return numberSort(key, label, (row) => {
    const value = get(row)
    const time = value ? Date.parse(value) : Number.NaN
    return Number.isNaN(time) ? null : time
  }, dir)
}

/** The text a class list is searched by, and the sorts shared by the manager and coach class lists. */
import type { ClassListItem } from '@/features/scheduling/types/classManagement.types'

export const CLASS_LIST_LOCAL = {
  clientKeys: ['seats'],
  matches: (item: ClassListItem, filters: Record<string, string>) =>
    !filters.seats || (filters.seats === 'OPEN') === (item.seatsLeft > 0),
  searchText: (item: ClassListItem) => `${item.name} ${item.courseName} ${item.coachName} ${item.roomName}`,
  sorts: [
    dateSort<ClassListItem>('start-newest', 'Khai giảng mới nhất', (item) => item.startDate, 'desc'),
    dateSort<ClassListItem>('start-oldest', 'Khai giảng sớm nhất', (item) => item.startDate, 'asc'),
    textSort<ClassListItem>('name-asc', 'Tên lớp A → Z', (item) => item.name),
    textSort<ClassListItem>('name-desc', 'Tên lớp Z → A', (item) => item.name, 'desc'),
    dateSort<ClassListItem>('end-oldest', 'Kết thúc sớm nhất', (item) => item.endDate, 'asc'),
    dateSort<ClassListItem>('end-newest', 'Kết thúc muộn nhất', (item) => item.endDate, 'desc'),
    textSort<ClassListItem>('coach-asc', 'Huấn luyện viên A → Z', (item) => item.coachName),
    textSort<ClassListItem>('coach-desc', 'Huấn luyện viên Z → A', (item) => item.coachName, 'desc'),
    textSort<ClassListItem>('room-asc', 'Phòng A → Z', (item) => item.roomName),
    textSort<ClassListItem>('room-desc', 'Phòng Z → A', (item) => item.roomName, 'desc'),
    numberSort<ClassListItem>('enrolled-desc', 'Sĩ số cao → thấp', (item) => item.enrolledCount, 'desc'),
    numberSort<ClassListItem>('enrolled-asc', 'Sĩ số thấp → cao', (item) => item.enrolledCount),
    numberSort<ClassListItem>('seats-desc', 'Còn nhiều chỗ nhất', (item) => item.seatsLeft, 'desc'),
  ],
  columnSorts: {
    'Lớp học': { asc: 'name-asc', desc: 'name-desc' },
    'Huấn luyện viên': { asc: 'coach-asc', desc: 'coach-desc' },
    Phòng: { asc: 'room-asc', desc: 'room-desc' },
    'Khai giảng': { asc: 'start-oldest', desc: 'start-newest', first: 'desc' as const },
    'Kết thúc': { asc: 'end-oldest', desc: 'end-newest' },
    'Sĩ số': { asc: 'enrolled-asc', desc: 'enrolled-desc', first: 'desc' as const },
  },
}
