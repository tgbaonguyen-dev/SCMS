import { useEffect, useState, type ReactNode } from 'react'
import { MemberPageHeader } from '@/components/domain/MemberPageHeader'
import { env } from '@/config/env'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getMyNotificationsApi,
  markAllNotificationsReadApi,
  type NotificationItemDto,
} from '@/features/notifications/api/notificationsApi'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { DashboardLayout, type DashboardNavItem } from './DashboardLayout'

export type MemberNavId =
  | 'home'
  | 'schedule'
  | 'my-classes'
  | 'classes'
  | 'memberships'
  | 'health'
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
  const { session, isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })
  const [unreadCount, setUnreadCount] = useState<number>(() => (env.useMockApi ? 2 : 0))
  const [recentNotifications, setRecentNotifications] = useState<NotificationItemDto[]>([])

  useEffect(() => {
    if (env.useMockApi || !isAuthenticated) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getMyNotificationsApi({ unreadOnly: false, page: 1, pageSize: 5 }, controller.signal)
        .then((res) => {
          setUnreadCount(res.unreadCount ?? 0)
          setRecentNotifications(res.items ?? [])
        })
        .catch(() => {
          // keep current count if offline or unauthenticated
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [isAuthenticated])

  const handleNotificationsClick = () => {
    if (env.useMockApi) {
      showToast({
        variant: 'info',
        title: `${unreadCount} thông báo mới`,
        description:
          'Nhắc buổi Boxing Nền Tảng K12 hôm nay 18:00 · Lớp Yoga Sáng K06 chờ chọn phương án.',
      })
      return
    }

    if (recentNotifications.length === 0) {
      showToast({
        variant: 'info',
        title: 'Chưa có thông báo mới',
        description: 'Mọi thông báo về lịch tập, gói thành viên và phiếu hỗ trợ sẽ xuất hiện tại đây.',
      })
      return
    }

    const latest = recentNotifications[0]
    showToast({
      variant: 'info',
      title: unreadCount > 0 ? `${unreadCount} thông báo chưa đọc · ${latest.title}` : latest.title,
      description: latest.content,
    })

    if (unreadCount > 0) {
      void markAllNotificationsReadApi()
        .then(() => {
          setUnreadCount(0)
          setRecentNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
        })
        .catch(() => {
          // ignore
        })
    }
  }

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
      id: 'my-classes',
      label: 'Lớp của tôi',
      active: activeNav === 'my-classes',
      onClick: () => onNavigate(ROUTES.MEMBER.MY_CLASSES),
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
      id: 'health',
      label: 'Sức khỏe & Chỉ số',
      active: activeNav === 'health',
      onClick: () => onNavigate(ROUTES.MEMBER.HEALTH),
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
      label: 'Hồ sơ cá nhân',
      active: activeNav === 'profile',
      onClick: () => onNavigate(ROUTES.MEMBER.PROFILE),
    },
  ]

  return (
    <DashboardLayout
      portalLabel="Cổng Học viên"
      navItems={navItems}
      userFullName={session?.user.fullName ?? 'Học viên Kinetra'}
      userEmail={session?.user.email ?? ''}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      <MemberPageHeader
        title={title}
        subtitle={subtitle}
        unreadNotifications={unreadCount}
        onNotificationsClick={handleNotificationsClick}
        onExploreClassesClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
      />

      {children}
    </DashboardLayout>
  )
}
