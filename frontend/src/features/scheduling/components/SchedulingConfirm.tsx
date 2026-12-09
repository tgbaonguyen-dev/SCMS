import { useEffect, useRef } from 'react'
import { ConfirmDestructiveModal, type ConfirmDestructiveModalProps } from '@/components/feedback/ConfirmDestructiveModal'

/**
 * The shared confirmation modal with the keyboard behaviour the UI standard asks for and the
 * component does not have yet: focus on "back", focus kept inside, Escape cancels, focus returned.
 */
export function SchedulingConfirm(props: Omit<ConfirmDestructiveModalProps, 'open'>) {
  const container = useRef<HTMLDivElement>(null)
  const cancelRef = useRef(props.onCancel)
  useEffect(() => { cancelRef.current = props.onCancel })

  useEffect(() => {
    const opener = document.activeElement
    const buttons = () => [...(container.current?.querySelectorAll('button') ?? [])]
    buttons()[0]?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        cancelRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = buttons()
      const next = items.indexOf(document.activeElement as HTMLButtonElement) + (event.shiftKey ? -1 : 1)
      event.preventDefault()
      items[(next + items.length) % items.length]?.focus()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      document.body.style.overflow = overflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return (
    <div ref={container}>
      <ConfirmDestructiveModal open {...props} />
    </div>
  )
}
