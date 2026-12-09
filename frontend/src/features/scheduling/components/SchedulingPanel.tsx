import { useEffect, useState, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { useManagementQuery } from '@/features/management/useManagementQuery'

/**
 * Reads the latest record and displays its details & actions inside a ManagementDialog popup
 * so opening a session or class never shifts or overflows the calendar behind it.
 */
export function RecordPanel<T>({ title, load, onClose, onBusy, onOutdated, children }: {
  title: (record: T | undefined) => string
  load: (signal: AbortSignal) => Promise<T>
  onClose: () => void
  /** A write is running: the page must not replace this panel. */
  onBusy: (busy: boolean) => void
  onOutdated: () => void
  children: (record: T, controls: { reload: () => void; setBusy: (busy: boolean) => void }) => ReactNode
}) {
  const { resource, retry } = useManagementQuery(load, { auxiliary: true })
  const [busy, setBusy] = useState(false)
  const record = resource.status === 'ready' ? resource.data : undefined

  function close() {
    if (busy) return
    // The record may be gone; do not leave its old row on screen.
    if (resource.status === 'error') onOutdated()
    onClose()
  }

  useEffect(() => { onBusy(busy) }, [busy, onBusy])
  useEffect(() => () => onBusy(false), [onBusy])

  return (
    <ManagementDialog title={title(record)} onClose={close}>
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được dữ liệu mới nhất" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {resource.status === 'loading' && (
        <DetailPanelSkeleton sections={1} label="Đang tải dữ liệu mới nhất..." />
      )}
      {record !== undefined && children(record, { reload: retry, setBusy })}
    </ManagementDialog>
  )
}
