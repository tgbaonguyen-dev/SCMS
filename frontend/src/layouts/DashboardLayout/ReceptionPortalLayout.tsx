import type { ReactNode } from 'react'
import type { LogoutReason } from '@/features/auth/types/auth.types'

export type ReceptionNavId = 'home' | 'counter' | 'orders' | 'needs-action' | 'cash-summary' | 'password'

export interface ReceptionPortalLayoutProps {
  activeNav: ReceptionNavId
  title: string
  subtitle: string
  badgeText?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
  headerAction?: ReactNode
  children: ReactNode
}

/**
 * Page header for Reception screens. The sidebar, topbar and menu come from InternalPortalRoute,
 * so `activeNav`, `onNavigate` and `onLoggedOut` are not read here.
 */
export function ReceptionPortalLayout({
  title,
  subtitle,
  badgeText,
  headerAction,
  children,
}: ReceptionPortalLayoutProps) {
  return (
    <>
      <div className="mb-[24px] flex flex-wrap items-end justify-between gap-[16px] border-b border-border-default pb-[20px]">
        <div className="flex flex-col gap-[6px]">
          {badgeText && (
            <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
              {badgeText}
            </p>
          )}
          <h1 className="font-display text-[28px] font-bold uppercase leading-[1.15] text-text-primary sm:text-[34px]">
            {title}
          </h1>
          <p className="max-w-[760px] font-sans text-[14px] leading-[1.55] text-text-secondary">
            {subtitle}
          </p>
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      <div>{children}</div>
    </>
  )
}
