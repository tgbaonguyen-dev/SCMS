import { useRef, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

/** Always a centered modal. `compact` 500px, `standard` 640px (default), `wide` 960px. */
export function ManagementDialog({
  title,
  children,
  onClose,
  compact = false,
  size,
  description,
  footer,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  compact?: boolean
  size?: 'compact' | 'standard' | 'wide'
  description?: string
  footer?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const modalMode = size ?? (compact ? 'compact' : 'standard')

  return (
    <Dialog.Root
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="kinetra-dialog-backdrop fixed inset-0 z-40 bg-[#05060a]/72 backdrop-blur-[10px]" />
        <Dialog.Popup
          initialFocus={heading}
          className={cn(
            'kinetra-dialog-popup fixed left-1/2 top-1/2 z-40 flex max-h-[88dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[12px] border border-border-strong bg-bg-card text-text-primary shadow-[0_32px_90px_-16px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.05),inset_0_1px_0_rgba(255,255,255,0.08)] outline-none',
            modalMode === 'wide' ? 'max-w-[960px]' : modalMode === 'standard' ? 'max-w-[640px]' : 'max-w-[500px]',
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-border-divider bg-bg-card px-5 py-4 sm:px-7 sm:py-5">
            <div className="min-w-0">
              <Dialog.Title ref={heading} tabIndex={-1} className="text-section-heading font-semibold text-text-primary">
                {title}
              </Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-sm text-text-secondary">{description}</Dialog.Description>}
            </div>
            <Dialog.Close
              aria-label="Đóng hộp thoại"
              className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border-strong bg-bg-surface text-text-secondary transition-all duration-150 hover:border-brand-orange/70 hover:bg-[#2a2f3f] hover:text-text-primary active:scale-95 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto bg-bg-card px-5 py-5 [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin] sm:px-7 sm:py-6">
            {children}
          </div>
          {footer && (
            <div className="shrink-0 border-t border-border-divider bg-bg-card px-5 py-3 sm:px-7">
              {footer}
            </div>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
