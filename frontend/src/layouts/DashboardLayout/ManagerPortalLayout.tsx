import type { ReactNode } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import type { LogoutReason } from '@/features/auth/types/auth.types'

export type ManagerNavId = 'home' | 'reports' | 'transactions' | 'audit-logs' | 'settings' | 'password'

export interface ManagerPortalLayoutProps {
  activeNav: ManagerNavId
  title: string
  subtitle?: string
  badgeText?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
  headerAction?: ReactNode
  children: ReactNode
}

/**
 * Clean page header for Manager screens (subtitle/badge prose omitted to avoid visual clutter).
 */
export function ManagerPortalLayout({
  title,
  headerAction,
  children,
}: ManagerPortalLayoutProps) {
  return (
    <>
      <PageHeader title={title} actions={headerAction} className="mb-6" />
      <div>{children}</div>
    </>
  )
}
