import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { MockMemberPortalProvider } from '@/app/providers/MemberPortalProvider'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { canManageMember } from '@/features/auth/types/identityAccess'
import { MembersManagementPage } from '@/pages/manager/MembersManagementPage'
import { StaffManagementPage } from '@/pages/manager/StaffManagementPage'
import { RbacPermissionsPage } from '@/pages/manager/RbacPermissionsPage'
import { ROUTES } from '@/config/routes'
import { startDemoMemberSession } from '@/features/auth/api/authApi'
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
import { BuyMembershipConfirmPage } from '@/pages/member/BuyMembershipConfirmPage'
import { CancelledClassChoicePage } from '@/pages/member/CancelledClassChoicePage'
import { MemberHomePage } from '@/pages/member/MemberHomePage'
import { MyMembershipsPage } from '@/pages/member/MyMembershipsPage'
import { MyReceiptsPage } from '@/pages/member/MyReceiptsPage'
import { MySchedulePage } from '@/pages/member/MySchedulePage'
import { MySupportTicketsPage } from '@/pages/member/MySupportTicketsPage'
import { QrPaymentPage } from '@/pages/member/QrPaymentPage'
import { CatalogPage } from '@/pages/public/CatalogPage'
import { ClassDetailPage } from '@/pages/public/ClassDetailPage'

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

interface StaffPortalProps {
  pathname: string
  children?: ReactNode
  onNavigate: (path: string, stateOrEmail?: string | Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function StaffPortal({ pathname, children, onNavigate, onLoggedOut }: StaffPortalProps) {
  const { session } = useAuth()
  const { logout, handleSessionExpired, isLoggingOut } = useLogout({ onLoggedOut })

  if (!session) return null

  const manager = session.user.role === USER_ROLE.Manager
  const portalHome = manager ? ROUTES.MANAGER.HOME
    : session.user.role === USER_ROLE.Receptionist ? ROUTES.RECEPTION.HOME : ROUTES.COACH.HOME
  const memberPath = manager ? ROUTES.MANAGER.MEMBERS : ROUTES.RECEPTION.MEMBERS
  const navItems: DashboardNavItem[] = [
    { id: 'home', label: 'Trang chủ', active: !children, onClick: () => onNavigate(portalHome) },
    ...(canManageMember(session.user, 'member.view')
      ? [{ id: 'members', label: 'Thành viên', active: pathname === memberPath || pathname.startsWith(`${memberPath}/`), onClick: () => onNavigate(memberPath) }]
      : []),
    ...(manager ? [
      { id: 'staff', label: 'Nhân sự', active: pathname === ROUTES.MANAGER.STAFF, onClick: () => onNavigate(ROUTES.MANAGER.STAFF) },
      { id: 'permissions', label: 'Phân quyền', active: pathname === ROUTES.MANAGER.PERMISSIONS, onClick: () => onNavigate(ROUTES.MANAGER.PERMISSIONS) },
    ] : []),
    {
      id: 'password',
      label: 'Đổi mật khẩu',
      onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
    },
  ]

  return (
    <DashboardLayout
      portalLabel={getPortalLabel(session.user.role)}
      navItems={navItems}
      managementSpacing={Boolean(children)}
      userFullName={session.user.fullName}
      userEmail={session.user.email}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      {children ?? <div className="flex max-w-[760px] flex-col items-start gap-[24px]">
        <div className="flex flex-col gap-[6px]">
          <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
            {getPortalLabel(session.user.role).toUpperCase()}
          </p>
          <h1 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
            XIN CHÀO, {session.user.fullName}
          </h1>
          <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
            Bạn đang đăng nhập với vai trò {session.user.role}. Cổng nhân sự nằm ngoài phạm vi Member
            Portal.
          </p>
        </div>

        <InlineBanner
          variant="success"
          title="Phiên đăng nhập đang hoạt động"
          description={`Tài khoản ${session.user.fullName} (${session.user.email}) · Vai trò: ${session.user.role}.`}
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
      </div>}
    </DashboardLayout>
  )
}

export function AppRouter() {
  const { session, isAuthenticated, lastLogoutReason, setSession } = useAuth()
  const [pathname, setPathname] = useState<string>(() => window.location.pathname)
  const [prefillEmail, setPrefillEmail] = useState<string>('')
  const [routeState, setRouteState] = useState<Record<string, string>>({})

  const navigate = useCallback(
    (nextPath: string, stateOrEmail?: string | Record<string, string>) => {
      let resolvedPath = nextPath
      if (typeof stateOrEmail === 'string') {
        setPrefillEmail(stateOrEmail)
        setRouteState({})
      } else if (stateOrEmail && typeof stateOrEmail === 'object') {
        setPrefillEmail('')
        setRouteState(stateOrEmail)
        if (nextPath === ROUTES.PUBLIC.CLASS_DETAIL && stateOrEmail.classId) {
          resolvedPath = `/classes/${encodeURIComponent(stateOrEmail.classId)}`
        }
      } else {
        setPrefillEmail('')
        setRouteState({})
      }

      if (window.location.pathname !== resolvedPath) {
        window.history.pushState({}, '', resolvedPath)
      }
      setPathname(resolvedPath)
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    },
    [],
  )

  useEffect(() => {
    const titleMap: Record<string, string> = {
      [ROUTES.MANAGER.MEMBERS]: 'Kinetra — Quản lý thành viên | SCMS',
      [ROUTES.RECEPTION.MEMBERS]: 'Kinetra — Thành viên | SCMS',
      [ROUTES.MANAGER.STAFF]: 'Kinetra — Quản lý nhân sự | SCMS',
      [ROUTES.MANAGER.PERMISSIONS]: 'Kinetra — Phân quyền vai trò | SCMS',
      [ROUTES.AUTH.LOGIN]: 'Kinetra — Đăng nhập | SCMS',
      [ROUTES.AUTH.REGISTER]: 'Kinetra — Đăng ký tài khoản | SCMS',
      [ROUTES.AUTH.ACTIVATE]: 'Kinetra — Kích hoạt tài khoản | SCMS',
      [ROUTES.AUTH.FORGOT_PASSWORD]: 'Kinetra — Quên mật khẩu | SCMS',
      [ROUTES.AUTH.CHANGE_PASSWORD]: 'Kinetra — Đổi mật khẩu | SCMS',
      [ROUTES.AUTH.LOGGED_OUT]: 'Kinetra — Đã đăng xuất | SCMS',
      [ROUTES.MEMBER.HOME]: 'Kinetra — Tổng quan tập luyện | SCMS',
      [ROUTES.MEMBER.MEMBERSHIPS]: 'Kinetra — Gói thành viên của tôi | SCMS',
      [ROUTES.MEMBER.MEMBERSHIP_CHECKOUT]: 'Kinetra — Xác nhận mua gói | SCMS',
      [ROUTES.MEMBER.PAYMENT_QR]: 'Kinetra — Thanh toán VietQR | SCMS',
      [ROUTES.MEMBER.SCHEDULE]: 'Kinetra — Lịch học của tôi | SCMS',
      [ROUTES.MEMBER.CANCELLED_CHOICE]: 'Kinetra — Chọn phương án lớp bị hủy | SCMS',
      [ROUTES.MEMBER.RECEIPTS]: 'Kinetra — Biên nhận của tôi | SCMS',
      [ROUTES.MEMBER.SUPPORT]: 'Kinetra — Phiếu hỗ trợ | SCMS',
      [ROUTES.PUBLIC.CLASSES]: 'Kinetra — Khám phá & Đăng ký lớp | SCMS',
      [ROUTES.MEMBER.CLASSES]: 'Kinetra — Khám phá & Đăng ký lớp | SCMS',
    }
    document.title = pathname.startsWith('/classes/')
      ? 'Kinetra — Chi tiết lớp học | SCMS'
      : (titleMap[pathname] ?? 'Kinetra Sports Center | SCMS')
  }, [pathname])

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
    void startDemoMemberSession().then((preview) => {
      setSession(preview)
      navigate(ROUTES.MEMBER.HOME)
    }).catch(() => navigate(ROUTES.AUTH.LOGIN))
  }, [navigate, setSession])

  function withPortal(page: ReactNode) {
    return env.useMockAuth ? <MockMemberPortalProvider>{page}</MockMemberPortalProvider> : page
  }

  // UC03 Alt 2 & UC06 R3: Staff with temporary password cannot access any other page until changed
  if (session?.mustChangePassword) {
    return <ChangePasswordPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />
  }

  if (pathname.startsWith('/classes/') && pathname !== ROUTES.PUBLIC.CLASSES) {
    const classIdFromPath = decodeURIComponent(pathname.slice('/classes/'.length))
    return withPortal(
      <ClassDetailPage
        classId={routeState.classId || classIdFromPath}
        onNavigate={navigate}
        onLoggedOut={handleLoggedOut}
      />
    )
  }

  const receptionMemberId = /^\/reception\/members\/([A-Za-z0-9_-]+)$/.exec(pathname)?.[1]
  const route = receptionMemberId ? ROUTES.RECEPTION.MEMBERS : pathname
  switch (route) {
    case ROUTES.AUTH.REGISTER:
      return <RegisterPage initialEmail={prefillEmail} onNavigate={navigate} />

    case ROUTES.AUTH.ACTIVATE:
      return <ActivateAccountPage initialEmail={prefillEmail} onNavigate={navigate} />

    case ROUTES.AUTH.FORGOT_PASSWORD:
      return <ForgotPasswordPage onNavigate={navigate} />

    case ROUTES.AUTH.CHANGE_PASSWORD:
      return session
        ? <ChangePasswordPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />
        : <LoginPage onNavigate={navigate} />

    case ROUTES.AUTH.LOGGED_OUT:
      return (
        <LoggedOutPage
          reason={lastLogoutReason ?? LOGOUT_REASON.Manual}
          onNavigate={navigate}
          onStartDemoSession={env.useMockAuth ? handleStartDemoSession : undefined}
        />
      )

    case ROUTES.PUBLIC.CLASSES:
    case ROUTES.MEMBER.CLASSES:
      return withPortal(
        <CatalogPage
          initialSport={routeState.sport}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.PUBLIC.CLASS_DETAIL:
      return withPortal(
        <ClassDetailPage
          classId={routeState.classId}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.CANCELLED_CHOICE:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(
        <CancelledClassChoicePage
          noticeId={routeState.noticeId}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.SCHEDULE:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(
        <MySchedulePage
          initialTab={
            routeState.tab === 'pending' || routeState.tab === 'month' ? routeState.tab : 'week'
          }
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.RECEIPTS:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(<MyReceiptsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />)

    case ROUTES.MEMBER.SUPPORT:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(<MySupportTicketsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />)

    case ROUTES.MEMBER.HOME:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(<MemberHomePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />)

    case ROUTES.MEMBER.MEMBERSHIPS:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(<MyMembershipsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />)

    case ROUTES.MEMBER.MEMBERSHIP_CHECKOUT:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(
        <BuyMembershipConfirmPage
          initialPlanId={routeState.planId}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.PAYMENT_QR:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return withPortal(
        <QrPaymentPage
          orderId={routeState.orderId}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MANAGER.MEMBERS:
    case ROUTES.MANAGER.STAFF:
    case ROUTES.MANAGER.PERMISSIONS:
    case ROUTES.RECEPTION.MEMBERS: {
      if (!session) return <LoginPage onNavigate={navigate} />

      const isMemberPage = pathname === ROUTES.MANAGER.MEMBERS || route === ROUTES.RECEPTION.MEMBERS
      const allowed = route === ROUTES.RECEPTION.MEMBERS
        ? canManageMember(session.user, 'member.view')
        : session.user.role === USER_ROLE.Manager

      let page: ReactNode
      if (!allowed) {
        page = <InlineBanner variant="error" title="Không có quyền truy cập" description="Vai trò hiện tại không được phép mở màn hình này." />
      } else if (isMemberPage) {
        page = <MembersManagementPage key={session.user.id} directMemberId={receptionMemberId}
          onOpenMember={route === ROUTES.RECEPTION.MEMBERS ? (id) => navigate(`${ROUTES.RECEPTION.MEMBERS}/${id}`) : undefined}
          onCloseMember={receptionMemberId ? () => navigate(ROUTES.RECEPTION.MEMBERS) : undefined}
          canViewHealth={session.user.role === USER_ROLE.Manager} canEdit={canManageMember(session.user, 'member.edit')}
          canLock={canManageMember(session.user, 'member.lock')} />
      } else {
        page = pathname === ROUTES.MANAGER.STAFF ? <StaffManagementPage /> : <RbacPermissionsPage />
      }

      return <StaffPortal key={session.user.id} pathname={pathname} onNavigate={navigate} onLoggedOut={handleLoggedOut}>{page}</StaffPortal>
    }

    case ROUTES.RECEPTION.HOME:
    case ROUTES.COACH.HOME:
    case ROUTES.MANAGER.HOME:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <StaffPortal pathname={pathname} onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.AUTH.LOGIN:
      return <LoginPage onNavigate={navigate} />

    default:
      if (isAuthenticated && pathname === ROUTES.PUBLIC.HOME) {
        if (session?.user.role === USER_ROLE.Member) {
          return withPortal(<MemberHomePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />)
        }
        return <StaffPortal pathname={pathname} onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      }
      return <LoginPage onNavigate={navigate} />
  }
}
