import type { ReactNode } from 'react'
import coachPattern from '@/assets/images/coach-pattern-bg.png'
import managerPattern from '@/assets/images/manager-pattern-bg.png'
import receptionPattern from '@/assets/images/reception-pattern-bg.png'
import { canAccessPortalRoute, internalRoutes, type StaffRole } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import { USER_ROLE, type AuthUser, type LogoutReason } from '@/features/auth/types/auth.types'
import { DashboardLayout, type DashboardNavGroup } from './DashboardLayout'

const portalBrand = {
  [USER_ROLE.Manager]: { label: 'Cổng Quản lý', pattern: managerPattern },
  [USER_ROLE.Coach]: { label: 'Cổng Huấn luyện viên', pattern: coachPattern },
  [USER_ROLE.Receptionist]: { label: 'Cổng Lễ tân', pattern: receptionPattern },
}

interface InternalPortalLayoutProps {
  role: StaffRole
  user: AuthUser
  permissions: unknown
  path: string
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
  notifications?: ReactNode
  children: ReactNode
}

export function InternalPortalLayout({ role, user, permissions, path, onNavigate, onLoggedOut,
  notifications, children }: InternalPortalLayoutProps) {
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })
  const brand = portalBrand[role]
  const groups = new Map<string, DashboardNavGroup>()
  for (const route of internalRoutes) {
    if (route.role !== role || !canAccessPortalRoute(route, user.role, permissions)) continue
    const group = groups.get(route.group) ?? { label: route.group, items: [] }
    group.items.push({ id: route.path, label: route.label, active: path === route.path,
      onClick: () => onNavigate(route.path) })
    groups.set(route.group, group)
  }

  return (
    <DashboardLayout
      portalLabel={brand.label}
      backgroundImage={brand.pattern}
      navGroups={[...groups.values()]}
      navItems={[{ id: ROUTES.AUTH.CHANGE_PASSWORD, label: 'Đổi mật khẩu',
        onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD) }]}
      topbar={(
        <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-border-divider pb-4">
          <p className="text-xs font-semibold tracking-wide text-text-muted">{brand.label}</p>
          {notifications}
        </header>
      )}
      userFullName={user.fullName}
      userEmail={user.email}
      isLoggingOut={isLoggingOut}
      onLogout={() => void logout()}
    >
      {children}
    </DashboardLayout>
  )
}
