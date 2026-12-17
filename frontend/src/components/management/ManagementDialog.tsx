import { useRef, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Drawer as BaseDrawer } from '@base-ui/react/drawer'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

/**
 * Shared Management Surface powered by @base-ui/react:
 * - Small popups / confirmations (`compact = true`): centered auto-height Graphite-Obsidian modal (`@base-ui/react/dialog`).
 * - Full CRUD forms & detail panels (`compact = false`): Linear/Stripe-style right slide-over sheet (`@base-ui/react/drawer`).
 * Keeps Sonner toasts above modals/sheets.
 */
export function ManagementDialog({
  title,
  children,
  onClose,
  compact = false,
  size,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  compact?: boolean
  size?: 'compact' | 'wide'
}) {
  const drawerTitle = useRef<HTMLHeadingElement>(null)
  const modalMode = size ?? (compact ? 'compact' : undefined)

  if (modalMode) {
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
            initialFocus={false}
            className={cn(
              'kinetra-dialog-popup fixed left-1/2 top-1/2 z-40 flex max-h-[88dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[12px] border border-white/[0.13] bg-[#14161d] text-text-primary shadow-[0_32px_90px_-16px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.05),inset_0_1px_0_rgba(255,255,255,0.08)] outline-none',
              modalMode === 'wide' ? 'max-w-[840px]' : 'max-w-[500px]',
            )}
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] bg-gradient-to-b from-[#1b1e28] to-[#161822] px-5 py-4 sm:px-7 sm:py-5">
              <Dialog.Title className="font-display text-[20px] font-bold leading-tight tracking-[-0.01em] text-text-primary">
                {title}
              </Dialog.Title>
              <Dialog.Close
                aria-label="Đóng hộp thoại"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-white/[0.1] bg-[#222633] text-text-secondary transition-all duration-150 hover:border-brand-orange/70 hover:bg-[#2a2f3f] hover:text-text-primary active:scale-95 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-[#12141b] px-5 py-5 [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin] sm:px-7 sm:py-6">
              {children}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    )
  }

  return (
    <BaseDrawer.Root
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
      swipeDirection="right"
    >
      <BaseDrawer.Portal>
        <BaseDrawer.Backdrop className="kinetra-drawer-backdrop fixed inset-0 z-40 bg-[#05060a]/68 backdrop-blur-[8px]" />
        <BaseDrawer.Viewport className="fixed inset-0 z-40 flex justify-end">
          <BaseDrawer.Popup
            initialFocus={drawerTitle}
            className={cn(
              'kinetra-drawer-right relative flex h-full w-full max-w-[600px] flex-col overflow-hidden border-l border-white/[0.12] bg-[#14161d] text-text-primary shadow-[-24px_0_80px_-16px_rgba(0,0,0,0.88),inset_1px_0_0_rgba(255,255,255,0.06)] outline-none',
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] bg-gradient-to-b from-[#1b1e28] to-[#161822] px-6 py-5">
              <BaseDrawer.Title ref={drawerTitle} tabIndex={-1} className="font-display text-[22px] font-bold leading-tight tracking-[-0.01em] text-text-primary">
                {title}
              </BaseDrawer.Title>
              <BaseDrawer.Close
                aria-label="Đóng hộp thoại"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-white/[0.1] bg-[#222633] text-text-secondary transition-all duration-150 hover:border-brand-orange/70 hover:bg-[#2a2f3f] hover:text-text-primary active:scale-95 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </BaseDrawer.Close>
            </div>
            <BaseDrawer.Content className="min-h-0 flex-1 overflow-y-auto bg-[#12141b] px-6 py-6 [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin]">
              {children}
            </BaseDrawer.Content>
          </BaseDrawer.Popup>
        </BaseDrawer.Viewport>
      </BaseDrawer.Portal>
    </BaseDrawer.Root>
  )
}
