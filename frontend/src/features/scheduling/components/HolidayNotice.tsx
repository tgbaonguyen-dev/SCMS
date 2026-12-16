import { listHolidayClosures } from '@/features/catalog/api/closureApi'
import { useManagementQuery } from '@/features/management/useManagementQuery'
import { formatDateVn } from '@/utils/date'

function loadHolidays(signal: AbortSignal) {
  return listHolidayClosures(undefined, signal)
}

export function HolidayNotice({ from, to }: { from: string; to: string }) {
  const { resource, retry } = useManagementQuery(loadHolidays, { auxiliary: true })
  if (resource.status === 'error') {
    return <button type="button" onClick={retry}>Không tải được ngày nghỉ. Thử lại</button>
  }
  if (resource.status !== 'ready') return null

  const holidays = resource.data.filter(h => h.startDate <= to && h.endDate >= from)
  if (!holidays.length) return null
  return (
    <aside aria-label="Lịch nghỉ trung tâm" className="rounded-lg border border-border-divider p-3 text-sm">
      <strong>Trung tâm nghỉ</strong>
      {holidays.map(h => (
        <p key={h.id}>{h.name} · {formatDateVn(h.startDate)}
          {h.endDate !== h.startDate && ' – ' + formatDateVn(h.endDate)}
        </p>
      ))}
    </aside>
  )
}
