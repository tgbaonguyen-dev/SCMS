import type { ReactNode } from 'react'
import { StatusDot, type StatusDotTone } from '@/components/domain/StatusDot'
import { ManagementDialog } from '@/components/management/ManagementDialog'

/**
 * The detail of one session, opened from a calendar card. The calendars show only the time and the class;
 * everything else (room, coach, state) is read here, with the actions that belong to the viewer.
 */
export function SessionDetailDialog({ title, sportName, sportColor, status, rows, actions, onClose }: {
  title: string
  sportName: string
  /** Colour of the sport dot; the sport name is read next to it. */
  sportColor: string
  status?: { label: string; tone: StatusDotTone }
  rows: readonly { label: string; value: ReactNode }[]
  actions?: ReactNode
  onClose: () => void
}) {
  return (
    <ManagementDialog compact title={title} onClose={onClose}
      footer={actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : undefined}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-text-secondary">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: sportColor }} />
            {sportName}
          </span>
          {status && <StatusDot tone={status.tone} label={status.label} />}
        </div>
        <dl className="grid grid-cols-1 gap-3.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5 text-[13px] sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label} className="min-w-0">
              <dt className="text-xs text-text-muted">{row.label}</dt>
              <dd className="mt-0.5 break-words font-medium text-text-primary">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </ManagementDialog>
  )
}
