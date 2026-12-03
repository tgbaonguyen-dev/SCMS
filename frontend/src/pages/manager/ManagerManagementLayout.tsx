import type { ReactNode } from 'react'
import managerPattern from '@/assets/images/manager-pattern-bg.png'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { AuthSession, LogoutReason } from '@/features/auth/types/auth.types'
import { DashboardLayout } from '@/layouts/DashboardLayout/DashboardLayout'
import { managerManagementNav } from './managerManagementNav'

export function ManagerManagementLayout({
  path, user, children, onNavigate, onLoggedOut,
}: {
  path: string
  user: AuthSession['user']
  children: ReactNode
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}) {
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })

  return (
    <DashboardLayout
      portalLabel="Cổng Quản lý"
      backgroundImage={managerPattern}
      navItems={managerManagementNav(path, onNavigate)}
      userFullName={user.fullName}
      userEmail={user.email}
      isLoggingOut={isLoggingOut}
      onLogout={() => void logout()}
    >
      {children}
    </DashboardLayout>
  )
}
