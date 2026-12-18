import type { ReactNode } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import type { LogoutReason } from '@/features/auth/types/auth.types'

export type CoachNavId = 'reports' | 'schedule' | 'classes' | 'sessions' | 'plans' | 'member-profile' | 'ai' | 'support' | 'password'

export interface CoachPortalLayoutProps {
  activeNav: CoachNavId
  title: string
  subtitle?: string
  badgeText?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
  headerAction?: ReactNode
  children: ReactNode
}

/**
 * Clean page header for Coach screens (subtitle/badge prose omitted to avoid visual clutter).
 */
export function CoachPortalLayout({
  title,
  headerAction,
  children,
}: CoachPortalLayoutProps) {
  return (
    <>
      <PageHeader title={title} actions={headerAction} className="mb-6" />
      <div>{children}</div>
    </>
  )
}
