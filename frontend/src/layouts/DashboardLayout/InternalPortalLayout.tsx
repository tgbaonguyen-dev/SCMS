import { useState, type ReactNode } from 'react'
import coachPattern from '@/assets/images/coach-pattern-bg.png'
import managerPattern from '@/assets/images/manager-pattern-bg.png'
import receptionPattern from '@/assets/images/reception-pattern-bg.png'
import { canAccessPortalRoute, internalRoutes, type StaffRole } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import { USER_ROLE, type AuthUser, type LogoutReason } from '@/features/auth/types/auth.types'
import { ReportFacilityIssueModal } from '@/features/support/components/ReportFacilityIssueModal'
import { useToast } from '@/hooks/useToast'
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
  const { showToast } = useToast()
  const [facilityOpen, setFacilityOpen] = useState(false)
  // The modal re-checks the same permission; this only decides whether the trigger is shown.
  const canReportFacility =
    role === USER_ROLE.Coach &&
    Array.isArray(permissions) &&
    permissions.includes('ticket.facility')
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
      navItems={
        canReportFacility
          ? [{ id: 'report-facility', label: 'Báo hỏng thiết bị', onClick: () => setFacilityOpen(true) }]
          : []
      }
      onChangePassword={() => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)}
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
      {facilityOpen && (
        <ReportFacilityIssueModal
          role={user.role}
          permissions={permissions}
          titlePolicy="manual"
          onClose={() => setFacilityOpen(false)}
          onSubmitted={() => {
            setFacilityOpen(false)
            showToast({ variant: 'success', title: 'Đã gửi báo hỏng thiết bị' })
          }}
        />
      )}
    </DashboardLayout>
  )
}
