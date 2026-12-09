import type { ReactNode } from 'react'
import { Drawer as BaseDrawer } from '@base-ui/react/drawer'
import { X } from 'lucide-react'
import { cn } from '@/utils/cn'

export interface DrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  eyebrow?: string
  side?: 'bottom' | 'right'
  footer?: ReactNode
  children: ReactNode
}

/**
 * Responsive detail sheet powered by @base-ui/react/drawer:
 * - Mobile (< md): swipe-down bottom sheet with drag handle.
 * - Desktop (md+): crisp centered Obsidian dialog (or right slide-over when side="right").
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  eyebrow,
  side = 'bottom',
  footer,
  children,
}: DrawerProps) {
  const isBottom = side === 'bottom'

  return (
    <BaseDrawer.Root
      open={open}
      onOpenChange={onOpenChange}
      swipeDirection={isBottom ? 'down' : 'right'}
    >
      <BaseDrawer.Portal>
        <BaseDrawer.Backdrop className="kinetra-drawer-backdrop fixed inset-0 z-50 bg-[#05060a]/72 backdrop-blur-[10px]" />
        <BaseDrawer.Viewport
          className={cn(
            'fixed inset-0 z-50 flex',
            isBottom && 'md:items-center md:justify-center md:p-6',
          )}
        >
          <BaseDrawer.Popup
            initialFocus={false}
            className={cn(
              'relative flex flex-col overflow-hidden border-white/[0.13] bg-[#14161d] text-text-primary shadow-[0_32px_90px_-16px_rgba(0,0,0,0.88),0_0_0_1px_rgba(255,255,255,0.05),inset_0_1px_0_rgba(255,255,255,0.1)] outline-none',
              !open && !title && 'pointer-events-none opacity-0',
              isBottom
                ? 'kinetra-drawer-bottom mt-auto max-h-[88dvh] w-full rounded-t-[14px] border-t md:my-auto md:max-h-[85dvh] md:max-w-[660px] md:rounded-[12px] md:border'
                : 'kinetra-drawer-right ml-auto h-full w-full max-w-[540px] border-l',
            )}
          >
            {isBottom && (
              <div className="flex justify-center bg-[#1b1e28] pt-3 pb-1 md:hidden">
                <span
                  aria-hidden="true"
                  className="h-[4px] w-[42px] rounded-full bg-white/[0.2]"
                />
              </div>
            )}

            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] bg-gradient-to-b from-[#1b1e28] to-[#161822] px-6 py-4">
              <div className="flex min-w-0 flex-col gap-1">
                {eyebrow && (
                  <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-orange">
                    {eyebrow}
                  </p>
                )}
                <BaseDrawer.Title className="font-display text-[22px] font-bold uppercase leading-[1.2] text-text-primary">
                  {title}
                </BaseDrawer.Title>
                {description && (
                  <BaseDrawer.Description className="font-sans text-[13px] leading-[1.5] text-text-secondary">
                    {description}
                  </BaseDrawer.Description>
                )}
              </div>

              <BaseDrawer.Close
                aria-label="Đóng"
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-white/[0.1] bg-[#222633] text-text-secondary transition-colors hover:border-brand-orange/70 hover:bg-[#2a2f3f] hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </BaseDrawer.Close>
            </div>

            <BaseDrawer.Content className="min-h-0 flex-1 overflow-y-auto bg-[#12141b] px-6 py-5 [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin]">
              {children}
            </BaseDrawer.Content>

            {footer && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-white/[0.08] bg-[#0e1016] px-6 py-4">
                {footer}
              </div>
            )}
          </BaseDrawer.Popup>
        </BaseDrawer.Viewport>
      </BaseDrawer.Portal>
    </BaseDrawer.Root>
  )
}
