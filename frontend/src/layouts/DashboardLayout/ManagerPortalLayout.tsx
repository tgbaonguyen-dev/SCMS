import type { ReactNode } from 'react'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { DashboardLayout, type DashboardNavItem } from './DashboardLayout'

export type ManagerNavId = 'home' | 'reports' | 'audit-logs' | 'settings' | 'password'

export interface ManagerPortalLayoutProps {
  activeNav: ManagerNavId
  title: string
  subtitle: string
  badgeText?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
  headerAction?: ReactNode
  children: ReactNode
}

export function ManagerPortalLayout({
  activeNav,
  title,
  subtitle,
  badgeText,
  onNavigate,
  onLoggedOut,
  headerAction,
  children,
}: ManagerPortalLayoutProps) {
  const { session } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })

  const navItems: DashboardNavItem[] = [
    {
      id: 'home',
      label: 'Tổng quan (G01)',
      active: activeNav === 'home',
      onClick: () => onNavigate(ROUTES.MANAGER.HOME),
    },
    {
      id: 'reports',
      label: 'Báo cáo (G15)',
      active: activeNav === 'reports',
      onClick: () => onNavigate(ROUTES.MANAGER.REPORTS),
    },
    {
      id: 'audit-logs',
      label: 'Nhật ký thao tác (G16)',
      active: activeNav === 'audit-logs',
      onClick: () => onNavigate(ROUTES.MANAGER.AUDIT_LOGS),
    },
    {
      id: 'settings',
      label: 'Cấu hình hệ thống (G17)',
      active: activeNav === 'settings',
      onClick: () => onNavigate(ROUTES.MANAGER.SETTINGS),
    },
    {
      id: 'password',
      label: 'Đổi mật khẩu',
      active: activeNav === 'password',
      onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
    },
  ]

  return (
    <DashboardLayout
      portalLabel="Cổng Quản lý"
      navItems={navItems}
      userFullName={session?.user.fullName ?? 'Quản lý Kinetra'}
      userEmail={session?.user.email ?? 'manager@kinetra.local'}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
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

      {children}
    </DashboardLayout>
  )
}
