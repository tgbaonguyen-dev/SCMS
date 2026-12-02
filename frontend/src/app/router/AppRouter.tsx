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
import { ActivateAccountPage } from '@/pages/auth/ActivateAccountPage'
import { ChangePasswordPage } from '@/pages/auth/ChangePasswordPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoggedOutPage } from '@/pages/auth/LoggedOutPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'

const MEMBER_NAV_ITEMS: DashboardNavItem[] = [
  { id: 'home', label: 'Trang chủ', active: true },
  { id: 'schedule', label: 'Lịch học của tôi' },
  { id: 'classes', label: 'Lớp của tôi' },
  { id: 'memberships', label: 'Gói của tôi' },
  { id: 'receipts', label: 'Biên nhận' },
  { id: 'support', label: 'Phiếu hỗ trợ' },
  { id: 'profile', label: 'Hồ sơ cá nhân' },
]

function getPortalLabel(role: AuthSession['user']['role']): string {
  switch (role) {
    case USER_ROLE.Coach:
      return 'Cổng Huấn luyện viên'
    case USER_ROLE.Receptionist:
      return 'Cổng Lễ tân'
    case USER_ROLE.Manager:
      return 'Cổng Quản lý'
    default:
      return 'Cổng Học viên'
  }
}

function createPreviewMemberSession(): AuthSession {
  return {
    accessToken: 'dev-preview-session-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    mustChangePassword: false,
    user: {
      id: 'mock-member-001',
      memberCode: 'M000123',
      fullName: 'Nguyễn Minh Khôi',
      phone: '0912345678',
      role: USER_ROLE.Member,
      permissions: [],
    },
  }
}

interface AuthenticatedPortalShellProps {
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function AuthenticatedPortalShell({ onNavigate, onLoggedOut }: AuthenticatedPortalShellProps) {
  const { session } = useAuth()
  const { logout, handleSessionExpired, isLoggingOut } = useLogout({ onLoggedOut })

  if (!session) return null

  return (
    <DashboardLayout
      portalLabel={getPortalLabel(session.user.role)}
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
            Phiên đã xác thực · Cụm Auth hoàn tất
          </p>
          <h1 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
            XIN CHÀO, {session.user.fullName}
          </h1>
          <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
            Bạn đã đăng nhập thành công. Nút{' '}
            <span className="font-medium text-text-primary">Đăng xuất</span> nằm ở chân Sidebar bên
            trái (Figma 36:30), hoặc bạn có thể kiểm thử Đổi mật khẩu (`A05`) ngay bên dưới.
          </p>
        </div>

        <InlineBanner
          variant="success"
          title="Phiên đăng nhập đang hoạt động"
          description={`Tài khoản ${session.user.fullName} (${session.user.phone})${session.user.memberCode ? ` · Mã TV: ${session.user.memberCode}` : ''} · Vai trò: ${session.user.role}.`}
        />

        <div className="flex flex-wrap items-center gap-[12px]">
          <Button
            type="button"
            variant="primary"
            onClick={() => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)}
          >
            ĐỔI MẬT KHẨU (A05)
          </Button>
          <Button
            type="button"
            variant="secondary"
            isLoading={isLoggingOut}
            loadingText="ĐANG ĐĂNG XUẤT..."
            onClick={() => {
              void logout()
            }}
          >
            ĐĂNG XUẤT (UC04)
          </Button>
          <Button type="button" variant="secondary" onClick={handleSessionExpired}>
            MÔ PHỎNG HẾT PHIÊN
          </Button>
        </div>
      </div>
    </DashboardLayout>
  )
}

export function AppRouter() {
  const { session, isAuthenticated, lastLogoutReason, setSession } = useAuth()
  const [pathname, setPathname] = useState<string>(() => window.location.pathname)
  const [prefillPhone, setPrefillPhone] = useState<string>('')

  const navigate = useCallback((nextPath: string, nextPrefillPhone?: string) => {
    setPrefillPhone(nextPrefillPhone ?? '')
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

  // UC03 Alt 2 & UC06 R3: Staff with temporary password cannot access any other page until changed
  if (session?.mustChangePassword) {
    return <ChangePasswordPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />
  }

  switch (pathname) {
    case ROUTES.AUTH.REGISTER:
      return <RegisterPage initialPhone={prefillPhone} onNavigate={navigate} />

    case ROUTES.AUTH.ACTIVATE:
      return <ActivateAccountPage initialPhone={prefillPhone} onNavigate={navigate} />

    case ROUTES.AUTH.FORGOT_PASSWORD:
      return <ForgotPasswordPage onNavigate={navigate} />

    case ROUTES.AUTH.CHANGE_PASSWORD:
      return <ChangePasswordPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.AUTH.LOGGED_OUT:
      return (
        <LoggedOutPage
          reason={lastLogoutReason ?? LOGOUT_REASON.Manual}
          onNavigate={navigate}
          onStartDemoSession={import.meta.env.DEV ? handleStartDemoSession : undefined}
        />
      )

    case ROUTES.MEMBER.HOME:
    case ROUTES.RECEPTION.HOME:
    case ROUTES.COACH.HOME:
    case ROUTES.MANAGER.HOME:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <AuthenticatedPortalShell onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.AUTH.LOGIN:
      return <LoginPage onNavigate={navigate} />

    default:
      if (isAuthenticated && pathname === ROUTES.PUBLIC.HOME) {
        return <AuthenticatedPortalShell onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      }
      return <LoginPage onNavigate={navigate} />
  }
}
