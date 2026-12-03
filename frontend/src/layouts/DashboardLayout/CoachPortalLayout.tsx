import type { ReactNode } from 'react'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { DashboardLayout, type DashboardNavItem } from './DashboardLayout'

export type CoachNavId = 'home' | 'plans' | 'ai' | 'password'

export interface CoachPortalLayoutProps {
  activeNav: CoachNavId
  title: string
  subtitle: string
  badgeText?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
  headerAction?: ReactNode
  children: ReactNode
}

export function CoachPortalLayout({
  activeNav,
  title,
  subtitle,
  badgeText,
  onNavigate,
  onLoggedOut,
  headerAction,
  children,
}: CoachPortalLayoutProps) {
  const { session } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })

  const navItems: DashboardNavItem[] = [
    {
      id: 'home',
      label: 'Tổng quan HLV',
      active: activeNav === 'home',
      onClick: () => onNavigate(ROUTES.COACH.HOME),
    },
    {
      id: 'plans',
      label: 'Kế hoạch tập (C04)',
      active: activeNav === 'plans',
      onClick: () => onNavigate(ROUTES.COACH.PLANS),
    },
    {
      id: 'ai',
      label: 'Gợi ý bài tập AI (C05)',
      active: activeNav === 'ai',
      onClick: () => onNavigate(ROUTES.COACH.AI_RECOMMENDATIONS),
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
      portalLabel="Cổng Huấn luyện viên"
      navItems={navItems}
      userFullName={session?.user.fullName ?? 'Nguyễn Minh Quân'}
      userEmail={session?.user.email ?? 'quan.nguyen@kinetra.vn'}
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
          <p className="max-w-[720px] font-sans text-[14px] leading-[1.55] text-text-secondary">
            {subtitle}
          </p>
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {children}
    </DashboardLayout>
  )
}
