import { useEffect } from 'react'
import { ConfirmDestructiveModal, type ConfirmDestructiveModalProps } from '@/components/feedback/ConfirmDestructiveModal'

/**
 * Confirmation modal wrapper ensuring initial keyboard focus lands on the cancel ("Quay lại")
 * action button while delegating focus trapping, Escape dismissal, and focus restoration to
 * @base-ui/react/dialog inside ConfirmDestructiveModal.
 */
export function SchedulingConfirm(props: Omit<ConfirmDestructiveModalProps, 'open'>) {
  useEffect(() => {
    const opener = document.activeElement
    const frame = window.requestAnimationFrame(() => {
      const firstButton = document.querySelector<HTMLButtonElement>('[role="dialog"] button')
      firstButton?.focus()
    })
    return () => {
      window.cancelAnimationFrame(frame)
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return <ConfirmDestructiveModal open {...props} />
}
