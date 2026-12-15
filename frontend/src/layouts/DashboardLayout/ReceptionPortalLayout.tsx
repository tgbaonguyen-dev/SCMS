import type { ReactNode } from 'react'
import { PremiumDivider } from '@/components/ui/PremiumDivider'
import type { LogoutReason } from '@/features/auth/types/auth.types'

export type ReceptionNavId = 'reports' | 'home' | 'counter' | 'orders' | 'needs-action' | 'cash-summary' | 'password'

export interface ReceptionPortalLayoutProps {
  activeNav: ReceptionNavId
  title: string
  subtitle?: string
  badgeText?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
  headerAction?: ReactNode
  children: ReactNode
}

/**
 * Clean page header for Reception screens (subtitle/badge prose omitted to avoid visual clutter).
 */
export function ReceptionPortalLayout({
  title,
  headerAction,
  children,
}: ReceptionPortalLayoutProps) {
  return (
    <>
      <div className="mb-4 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
            {title}
          </h1>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
        <PremiumDivider />
      </div>

      <div>{children}</div>
    </>
  )
}
