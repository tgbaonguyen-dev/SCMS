import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'

export function ManagementDialog({
  title, children, onClose, compact = false,
}: { title: string; children: ReactNode; onClose: () => void; compact?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const trigger = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto rounded border border-border-strong bg-bg-surface p-5 text-text-primary backdrop:bg-black/75 sm:p-7 ${compact ? 'max-w-[520px]' : 'max-w-[680px]'}`}
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <h2 id={titleId} className="font-display text-2xl font-bold leading-tight">{title}</h2>
        <Button variant="ghost" aria-label="Đóng hộp thoại" className="shrink-0 px-2 py-1 text-base" onClick={onClose}>
          <span aria-hidden="true">×</span>
        </Button>
      </div>
      {children}
    </dialog>
  )
}
