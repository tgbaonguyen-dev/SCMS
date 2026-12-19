import { SearchField } from '@/components/management/ToolbarControls'

/** Instant search shared by the Manager, Coach and Member calendars. */
export function CalendarSearchBox({ value, onChange, matched, total }: {
  value: string
  onChange: (value: string) => void
  /** Items that match, out of `total`; shown while a search is active. */
  matched?: number
  total?: number
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <SearchField label="Tìm buổi học trên lịch" placeholder="Tìm theo lớp, môn, phòng hoặc huấn luyện viên"
        value={value} onChange={onChange} />
      {value.trim() && matched !== undefined && total !== undefined && (
        <p role="status" className="whitespace-nowrap text-sm tabular-nums text-text-secondary">
          {matched} / {total} buổi khớp
        </p>
      )}
    </div>
  )
}
