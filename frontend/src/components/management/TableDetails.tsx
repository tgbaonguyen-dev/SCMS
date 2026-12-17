import { Popover } from '@base-ui/react/popover'
import type { ReactNode } from 'react'

export function TableDetails({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger className="cursor-pointer text-left font-medium underline decoration-text-muted underline-offset-4">
        {label}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label={label}
            className="grid max-h-[min(60vh,var(--available-height))] w-72 max-w-[90vw] gap-2 overflow-auto rounded-lg border border-border-divider bg-bg-surface p-4 font-sans text-[13px] wrap-anywhere whitespace-normal text-text-primary shadow-xl"
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
