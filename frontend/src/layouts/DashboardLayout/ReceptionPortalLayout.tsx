import type { ReactNode } from 'react'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { DashboardLayout, type DashboardNavItem } from './DashboardLayout'

export type ReceptionNavId = 'home' | 'orders' | 'needs-action' | 'cash-summary' | 'password'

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

export function ReceptionPortalLayout({
  activeNav,
  title,
  subtitle,
  badgeText,
  onNavigate,
  onLoggedOut,
  headerAction,
  children,
}: ReceptionPortalLayoutProps) {
  const { session } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })

  const navItems: DashboardNavItem[] = [
    {
      id: 'home',
      label: 'Quầy Lễ tân',
      active: activeNav === 'home',
      onClick: () => onNavigate(ROUTES.RECEPTION.HOME),
    },
    {
      id: 'orders',
      label: 'Đơn & Biên nhận (R07)',
      active: activeNav === 'orders',
      onClick: () => onNavigate(ROUTES.RECEPTION.ORDERS),
    },
    {
      id: 'needs-action',
      label: 'Cần xử lý (R08)',
      active: activeNav === 'needs-action',
      onClick: () => onNavigate(ROUTES.RECEPTION.NEEDS_ACTION),
    },
    {
      id: 'cash-summary',
      label: 'Chốt quỹ ngày (R11)',
      active: activeNav === 'cash-summary',
      onClick: () => onNavigate(ROUTES.RECEPTION.CASH_SUMMARY),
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
      portalLabel="Cổng Lễ tân"
      navItems={navItems}
      userFullName={session?.user.fullName ?? 'Lễ tân'}
      userEmail={session?.user.email ?? ''}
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
