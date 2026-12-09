import { ConfirmDestructiveModal, type ConfirmDestructiveModalProps } from '@/components/feedback/ConfirmDestructiveModal'

/**
 * Shared catalog confirmation modal.
 * ConfirmDestructiveModal is powered by @base-ui/react/dialog (built-in focus trap, Escape dismiss, and focus return).
 */
export function CatalogConfirm(props: Omit<ConfirmDestructiveModalProps, 'open'>) {
  return <ConfirmDestructiveModal open {...props} />
}
