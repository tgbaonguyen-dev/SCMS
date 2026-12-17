import { useState, type ReactNode } from 'react'
import coachPattern from '@/assets/images/coach-pattern-bg.png'
import managerPattern from '@/assets/images/manager-pattern-bg.png'
import receptionPattern from '@/assets/images/reception-pattern-bg.png'
import { canAccessPortalRoute, hasPermissionCode, internalRoutes, type StaffRole } from '@/config/portalAccess'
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
    if (route.role !== role || route.hideInSidebar || !canAccessPortalRoute(route, user.role, permissions)) continue
    const group = groups.get(route.group) ?? { label: route.group, items: [] }
    if (route.path === ROUTES.RECEPTION.COUNTER) {
      const canLookup = hasPermissionCode(permissions, 'member.view')
      const canRegister = hasPermissionCode(permissions, 'member.register')
      const registering = canRegister && (!canLookup || new URLSearchParams(window.location.search).get('register') === '1')
      if (canLookup) {
        group.items.push({
          id: route.path, label: 'Tìm Học Viên', active: path === route.path && !registering,
          onClick: () => onNavigate(route.path),
        })
      }
      if (canRegister) {
        const registrationPath = `${route.path}?register=1`
        group.items.push({
          id: registrationPath, label: 'Đăng Ký Học Viên Mới', active: path === route.path && registering,
          onClick: () => onNavigate(registrationPath),
        })
      }
    } else {
      const active = path === route.path || (route.path === '/coach/schedule' && path === ROUTES.COACH.SESSIONS)
      group.items.push({ id: route.path, label: route.label, active, onClick: () => onNavigate(route.path) })
    }
    groups.set(route.group, group)
  }
  if (canReportFacility) {
    const personalGroup = groups.get('Cá Nhân') ?? { label: 'Cá Nhân', items: [] }
    personalGroup.items.push({
      id: 'report-facility',
      label: 'Báo Hỏng Thiết Bị',
      onClick: () => setFacilityOpen(true),
    })
    groups.set('Cá Nhân', personalGroup)
  }

  return (
    <DashboardLayout
      portalLabel={brand.label}
      backgroundImage={brand.pattern}
      navGroups={[...groups.values()]}
      navItems={[]}
      onChangePassword={() => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)}
      topbar={
        notifications ? (
          <div className="flex min-w-0 items-center justify-end">
            {notifications}
          </div>
        ) : undefined
      }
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
