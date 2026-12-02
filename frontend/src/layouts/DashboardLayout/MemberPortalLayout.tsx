import type { ReactNode } from 'react'
import { MemberPageHeader } from '@/components/domain/MemberPageHeader'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { DashboardLayout, type DashboardNavItem } from './DashboardLayout'

export type MemberNavId =
  | 'home'
  | 'schedule'
  | 'classes'
  | 'memberships'
  | 'receipts'
  | 'support'
  | 'profile'

export interface MemberPortalLayoutProps {
  activeNav: MemberNavId
  title: string
  subtitle: string
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
  children: ReactNode
}

export function MemberPortalLayout({
  activeNav,
  title,
  subtitle,
  onNavigate,
  onLoggedOut,
  children,
}: MemberPortalLayoutProps) {
  const { session } = useAuth()
  const { showToast } = useToast()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })

  const navItems: DashboardNavItem[] = [
    {
      id: 'home',
      label: 'Trang chủ',
      active: activeNav === 'home',
      onClick: () => onNavigate(ROUTES.MEMBER.HOME),
    },
    {
      id: 'schedule',
      label: 'Lịch học của tôi',
      active: activeNav === 'schedule',
      onClick: () => onNavigate(ROUTES.MEMBER.SCHEDULE),
    },
    {
      id: 'classes',
      label: 'Khám phá & Đăng ký lớp',
      active: activeNav === 'classes',
      onClick: () => onNavigate(ROUTES.PUBLIC.CLASSES),
    },
    {
      id: 'memberships',
      label: 'Gói của tôi',
      active: activeNav === 'memberships',
      onClick: () => onNavigate(ROUTES.MEMBER.MEMBERSHIPS),
    },
    {
      id: 'receipts',
      label: 'Biên nhận',
      active: activeNav === 'receipts',
      onClick: () => onNavigate(ROUTES.MEMBER.RECEIPTS),
    },
    {
      id: 'support',
      label: 'Phiếu hỗ trợ',
      active: activeNav === 'support',
      onClick: () => onNavigate(ROUTES.MEMBER.SUPPORT),
    },
    {
      id: 'profile',
      label: 'Đổi mật khẩu',
      active: activeNav === 'profile',
      onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
    },
  ]

  return (
    <DashboardLayout
      portalLabel="Cổng Học viên"
      navItems={navItems}
      userFullName={session?.user.fullName ?? 'Nguyễn Minh Khôi'}
      userEmail={session?.user.email ?? 'khoi.nguyen@example.com'}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      <MemberPageHeader
        title={title}
        subtitle={subtitle}
        unreadNotifications={2}
        onNotificationsClick={() =>
          showToast({
            variant: 'info',
            title: '2 thông báo mới',
            description:
              'Nhắc buổi Boxing Nền Tảng K12 hôm nay 18:00 · Lớp Yoga Sáng K06 chờ chọn phương án.',
          })
        }
        onExploreClassesClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
      />

      {children}
    </DashboardLayout>
  )
}
