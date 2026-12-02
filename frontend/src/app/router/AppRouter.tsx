import { useCallback, useEffect, useState } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import {
  LOGOUT_REASON,
  USER_ROLE,
  type AuthSession,
  type LogoutReason,
} from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { DashboardLayout, type DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'
import { LoggedOutPage } from '@/pages/auth/LoggedOutPage'
import { LoginPage } from '@/pages/auth/LoginPage'

const MEMBER_NAV_ITEMS: DashboardNavItem[] = [
  { id: 'home', label: 'Trang chủ', active: true },
  { id: 'schedule', label: 'Lịch học của tôi' },
  { id: 'classes', label: 'Lớp của tôi' },
  { id: 'memberships', label: 'Gói của tôi' },
  { id: 'receipts', label: 'Biên nhận' },
  { id: 'support', label: 'Phiếu hỗ trợ' },
  { id: 'profile', label: 'Hồ sơ cá nhân' },
]

function createPreviewMemberSession(): AuthSession {
  return {
    accessToken: 'dev-preview-session-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    mustChangePassword: false,
    user: {
      id: 'preview-member-001',
      fullName: 'Nguyễn Minh Khôi',
      phone: '0912345678',
      role: USER_ROLE.Member,
      permissions: [],
    },
  }
}

interface AuthenticatedPortalShellProps {
  onLoggedOut: (reason: LogoutReason) => void
}

function AuthenticatedPortalShell({ onLoggedOut }: AuthenticatedPortalShellProps) {
  const { session } = useAuth()
  const { logout, handleSessionExpired, isLoggingOut } = useLogout({ onLoggedOut })

  if (!session) return null

  return (
    <DashboardLayout
      portalLabel="Cổng Học viên"
      navItems={MEMBER_NAV_ITEMS}
      userFullName={session.user.fullName}
      userPhone={session.user.phone}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      <div className="flex max-w-[760px] flex-col items-start gap-[24px]">
        <div className="flex flex-col gap-[6px]">
          <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
            Kiểm thử luồng Đăng xuất (UC04)
          </p>
          <h1 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
            PHIÊN ĐĂNG NHẬP HIỆN TẠI
          </h1>
          <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
            Theo Figma (node 36:30) và SRS UC04, nút{' '}
            <span className="font-medium text-text-primary">Đăng xuất</span> nằm ở chân thanh
            menu bên trái và thực thi trực tiếp không cần hộp xác nhận.
          </p>
        </div>

        <InlineBanner
          variant="info"
          title="Đang đăng nhập trên thiết bị này"
          description={`Tài khoản ${session.user.fullName} (${session.user.phone}) · Vai trò: ${session.user.role}. Bấm "Đăng xuất" ở góc dưới bên trái Sidebar để chạy trọn vẹn UC04.`}
        />

        <div className="flex flex-wrap items-center gap-[12px]">
          <Button
            type="button"
            variant="primary"
            isLoading={isLoggingOut}
            loadingText="ĐANG ĐĂNG XUẤT..."
            onClick={() => {
              void logout()
            }}
          >
            ĐĂNG XUẤT NGAY (UC04)
          </Button>
          <Button type="button" variant="secondary" onClick={handleSessionExpired}>
            MÔ PHỎNG HẾT PHIÊN (UC04 ALT 1)
          </Button>
        </div>
      </div>
    </DashboardLayout>
  )
}

export function AppRouter() {
  const { isAuthenticated, lastLogoutReason, setSession } = useAuth()
  const [pathname, setPathname] = useState<string>(() => window.location.pathname)

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath)
    }
    setPathname(nextPath)
  }, [])

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleLoggedOut = useCallback(
    (reason: LogoutReason) => {
      if (reason === LOGOUT_REASON.SessionExpired) {
        navigate(ROUTES.AUTH.LOGIN)
      } else {
        navigate(ROUTES.AUTH.LOGGED_OUT)
      }
    },
    [navigate],
  )

  const handleStartDemoSession = useCallback(() => {
    setSession(createPreviewMemberSession())
    navigate(ROUTES.MEMBER.HOME)
  }, [navigate, setSession])

  if (pathname === ROUTES.AUTH.LOGGED_OUT) {
    return (
      <LoggedOutPage
        reason={lastLogoutReason ?? LOGOUT_REASON.Manual}
        onNavigate={navigate}
        onStartDemoSession={import.meta.env.DEV ? handleStartDemoSession : undefined}
      />
    )
  }

  if (
    pathname === ROUTES.MEMBER.HOME ||
    pathname === ROUTES.RECEPTION.HOME ||
    pathname === ROUTES.COACH.HOME ||
    pathname === ROUTES.MANAGER.HOME
  ) {
    if (!isAuthenticated) {
      return <LoginPage onNavigate={navigate} />
    }
    return <AuthenticatedPortalShell onLoggedOut={handleLoggedOut} />
  }

  // Default route: authenticated users enter their portal shell; guests see Login (A01)
  if (isAuthenticated && pathname === ROUTES.PUBLIC.HOME) {
    return <AuthenticatedPortalShell onLoggedOut={handleLoggedOut} />
  }

  return <LoginPage onNavigate={navigate} />
}
