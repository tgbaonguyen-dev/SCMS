import { useEffect, useRef } from 'react'
import { ConfirmDestructiveModal, type ConfirmDestructiveModalProps } from '@/components/feedback/ConfirmDestructiveModal'

/**
 * Shows the shared destructive modal inside a native modal dialog, which supplies the focus
 * trap, Escape to cancel and focus return that the shared component does not have itself.
 */
export function CatalogConfirm(props: Omit<ConfirmDestructiveModalProps, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null)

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
    <dialog ref={ref} aria-label={props.title}
      className="m-0 h-full max-h-none w-full max-w-none bg-transparent text-text-primary backdrop:bg-transparent"
      onCancel={(event) => {
        event.preventDefault()
        props.onCancel()
      }}>
      <ConfirmDestructiveModal open {...props} />
    </dialog>
  )
}
