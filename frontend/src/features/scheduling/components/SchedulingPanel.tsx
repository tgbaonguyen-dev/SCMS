import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { useManagementQuery } from '@/features/management/useManagementQuery'

/**
 * Reads the latest record and shows its form in a panel inside the page. It is deliberately not an
 * overlay: the shared `Modal` of the UI standard does not exist yet, and a native modal dialog
 * would hide the toasts. Focus moves to the heading and returns to the opener; Escape closes.
 * `load` must be stable.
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
  const section = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const record = resource.status === 'ready' ? resource.data : undefined

  function close() {
    if (busy) return
    // The record may be gone; do not leave its old row on screen.
    if (resource.status === 'error') onOutdated()
    onClose()
  }

  const closeRef = useRef(close)
  useEffect(() => { closeRef.current = close })
  useEffect(() => { onBusy(busy) }, [busy, onBusy])
  useEffect(() => () => onBusy(false), [onBusy])

  useEffect(() => {
    const opener = document.activeElement
    const node = section.current
    heading.current?.focus()
    node?.scrollIntoView({ block: 'nearest' })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      const lost = document.activeElement === document.body || node?.contains(document.activeElement)
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return (
    <section ref={section} aria-labelledby={titleId}
      className="flex w-full max-w-[720px] scroll-mt-20 flex-col gap-4 rounded border border-border-strong bg-bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} ref={heading} tabIndex={-1}
          className="font-display text-xl font-bold leading-tight text-text-primary focus:outline-none">
          {title(record)}
        </h2>
        <button type="button" aria-label="Đóng bảng thao tác" disabled={busy} onClick={close}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded text-lg text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-orange disabled:cursor-not-allowed disabled:opacity-60">
          <span aria-hidden="true">×</span>
        </button>
      </div>
      {resource.status === 'error' && (
        <InlineBanner variant="error" title="Không tải được dữ liệu mới nhất" description={resource.message}
          actionLabel="Thử lại" onAction={retry} />
      )}
      {resource.status === 'loading' && <p role="status" className="text-sm text-text-muted">Đang tải dữ liệu mới nhất…</p>}
      {record !== undefined && children(record, { reload: retry, setBusy })}
    </section>
  )
}
