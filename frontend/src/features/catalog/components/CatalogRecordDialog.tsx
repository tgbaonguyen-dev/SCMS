import type { ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'
import { useManagementQuery } from '@/features/management/useManagementQuery'

/**
 * Reads the latest record before an edit form exists, so the form never starts from a list row.
 * `load` must be stable. `reload` discards the form and reads the record again.
 */
export function CatalogRecordDialog<T>({ title, load, onClose, onOutdated, children }: {
  title: string
  load: (signal: AbortSignal) => Promise<T>
  onClose: () => void
  onOutdated: () => void
  children: (record: T, reload: () => void) => ReactNode
}) {
  const { resource, retry } = useManagementQuery(load, { auxiliary: true })
  if (resource.status === 'ready') return children(resource.data, retry)

  return (
    <ManagementDialog title={title} onClose={() => {
      // The record may be gone; do not leave its old row on screen.
      if (resource.status === 'error') onOutdated()
      onClose()
    }}>
      {resource.status === 'error'
        ? <InlineBanner variant="error" title="Không tải được dữ liệu mới nhất" description={resource.message}
            actionLabel="Thử lại" onAction={retry} />
        : <DetailPanelSkeleton sections={2} label="Đang tải dữ liệu mới nhất…" />}
    </ManagementDialog>
  )
}
