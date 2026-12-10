import type { ReactNode } from 'react'

export function VietQrFrame({ children }: { children: ReactNode }) {
  return (
    <figure aria-label="VietQR" className="w-fit max-w-full shrink-0 overflow-hidden rounded-xl border border-border-strong bg-white">
      <div className="flex items-center justify-between gap-6 border-b-4 border-brand-orange bg-bg-surface px-4 py-2 font-display text-sm font-bold text-white">
        <span>KINETRA</span>
        <span>VietQR</span>
      </div>
      <div className="flex justify-center p-3 [&>img]:max-w-full [&>svg]:h-auto [&>svg]:max-w-full">{children}</div>
    </figure>
  )
}
