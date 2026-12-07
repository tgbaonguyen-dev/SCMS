import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { internalRoutes } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import {
  LOGOUT_REASON,
  USER_ROLE,
  type AuthSession,
  type LoginResponse,
  type LogoutReason,
} from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { CoachProfilePage } from '@/pages/coach/CoachProfilePage'
import { ErrorPage } from '@/pages/shared/ErrorPage'
import { InternalPortalRoute } from './InternalPortalRoute'
import { ActivateAccountPage } from '@/pages/auth/ActivateAccountPage'
import { ChangePasswordPage } from '@/pages/auth/ChangePasswordPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { LoggedOutPage } from '@/pages/auth/LoggedOutPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { CoachAiRecommendationPage } from '@/pages/coach/CoachAiRecommendationPage'
import { CoachMemberProfilePage } from '@/pages/coach/CoachMemberProfilePage'
import { CoachTrainingPlansPage } from '@/pages/coach/CoachTrainingPlansPage'
import { SessionTrainingWorkspacePage } from '@/pages/coach/SessionTrainingWorkspacePage'
import type { ReportTabType } from '@/features/reporting/types/manager.types'
import { AuditLogsPage } from '@/pages/manager/AuditLogsPage'
import { CoursesManagePage } from '@/pages/manager/CoursesManagePage'
import { EquipmentCatalogPage } from '@/pages/manager/EquipmentCatalogPage'
import { RoomsManagePage } from '@/pages/manager/RoomsManagePage'
import { SportsManagePage } from '@/pages/manager/SportsManagePage'
import { ManagerDashboardPage } from '@/pages/manager/ManagerDashboardPage'
import { ManagerReportsPage } from '@/pages/manager/ManagerReportsPage'
import { ManagerReviewsPage } from '@/pages/manager/ManagerReviewsPage'
import { MembershipPlansManagePage } from '@/pages/manager/MembershipPlansManagePage'
import { MembersManagementPage } from '@/pages/manager/MembersManagementPage'
import { RbacPermissionsPage } from '@/pages/manager/RbacPermissionsPage'
import { StaffManagementPage } from '@/pages/manager/StaffManagementPage'
import { SystemSettingsPage } from '@/pages/manager/SystemSettingsPage'
import { BuyMembershipConfirmPage } from '@/pages/member/BuyMembershipConfirmPage'
import { CancelledClassChoicePage } from '@/pages/member/CancelledClassChoicePage'
import { HealthMetricsPage } from '@/pages/member/HealthMetricsPage'
import { MemberHomePage } from '@/pages/member/MemberHomePage'
import { MemberProfilePage } from '@/pages/member/MemberProfilePage'
import { MyClassDetailPage } from '@/pages/member/MyClassDetailPage'
import { MyMembershipsPage } from '@/pages/member/MyMembershipsPage'
import { MyReceiptsPage } from '@/pages/member/MyReceiptsPage'
import { TransactionHistoryPage } from '@/pages/shared/TransactionHistoryPage'
import { MySchedulePage } from '@/pages/member/MySchedulePage'
import { MySupportTicketsPage } from '@/pages/member/MySupportTicketsPage'
import { QrPaymentPage } from '@/pages/member/QrPaymentPage'
import { CatalogPage } from '@/pages/public/CatalogPage'
import { ClassDetailPage } from '@/pages/public/ClassDetailPage'
import { CoachDetailPage } from '@/pages/public/CoachDetailPage'
import { CoachesPage } from '@/pages/public/CoachesPage'
import { LandingPage } from '@/pages/public/LandingPage'
import { MembershipPlansPage } from '@/pages/public/MembershipPlansPage'
import { PublicSupportPage } from '@/pages/public/PublicSupportPage'
import { ReceptionCashSummaryPage } from '@/pages/reception/ReceptionCashSummaryPage'
import { ReceptionNeedsActionPage } from '@/pages/reception/ReceptionNeedsActionPage'
import { ReceptionOrdersReceiptsPage } from '@/pages/reception/ReceptionOrdersReceiptsPage'
import { CounterPage, DeskOrderDetail } from '@/pages/reception/CounterPage'
import { SupportQueuePage } from '@/pages/reception/SupportQueuePage'
import { NotificationsPage } from '@/pages/shared/NotificationsPage'

type RouteState = Record<string, string>

function readRouteState(): RouteState {
  return {
    ...Object.fromEntries(new URLSearchParams(window.location.search)),
    ...window.history.state?.scmsRouteState,
  }
}

function getDetailId(pathname: string, prefix: string): string | undefined {
  if (!pathname.startsWith(prefix)) return
  const segment = pathname.slice(prefix.length)
  if (!segment || segment.includes('/')) return
  try {
    const value = decodeURIComponent(segment)
    if (value && !value.includes('/')) return value
  } catch {
    // Invalid percent encoding is handled as an unknown route.
  }
}

const managementPages = {
  [ROUTES.MANAGER.MEMBERS]: MembersManagementPage,
  [ROUTES.MANAGER.SPORTS]: SportsManagePage,
  [ROUTES.MANAGER.ROOMS]: RoomsManagePage,
  [ROUTES.MANAGER.EQUIPMENT]: EquipmentCatalogPage,
  [ROUTES.MANAGER.COURSES]: CoursesManagePage,
  [ROUTES.MANAGER.STAFF]: StaffManagementPage,
  [ROUTES.MANAGER.PERMISSIONS]: RbacPermissionsPage,
  [ROUTES.MANAGER.MEMBERSHIP_PLANS]: MembershipPlansManagePage,
  [ROUTES.RECEPTION.SUPPORT]: SupportQueuePage,
} as const

function createPreviewMemberSession(): AuthSession {
  return {
    accessToken: 'dev-preview-session-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    mustChangePassword: false,
    user: {
      id: 'mock-member-001',
      memberCode: 'M000123',
      fullName: 'Nguyễn Minh Khôi',
      email: 'khoi.nguyen@example.com',
      phone: '0912345678',
      role: USER_ROLE.Member,
      permissions: [],
    },
  }
}

export function AppRouter() {
  const { session, isAuthenticated, lastLogoutReason, setSession } = useAuth()
  const [pathname, setPathname] = useState<string>(() => window.location.pathname)
  const [prefillEmail, setPrefillEmail] = useState<string>('')
  const [routeState, setRouteState] = useState<RouteState>(readRouteState)
  const lastUserId = useRef(session?.user.id)
  const returnAfterExpiry = useRef<{ url: string; state: RouteState; userId?: string } | null>(null)

  useEffect(() => {
    if (session) lastUserId.current = session.user.id
  }, [session])

  const navigate = useCallback(
    (nextPath: string, stateOrEmail?: string | Record<string, string>) => {
      let resolvedPath = nextPath
      const state = typeof stateOrEmail === 'object' ? stateOrEmail : {}
      setPrefillEmail(typeof stateOrEmail === 'string' ? stateOrEmail : '')
      if (nextPath === ROUTES.PUBLIC.CLASS_DETAIL && state.classId) {
        resolvedPath = `/classes/${encodeURIComponent(state.classId)}`
      } else if (nextPath === ROUTES.PUBLIC.COACH_DETAIL && state.coachId) {
        resolvedPath = `/coaches/${encodeURIComponent(state.coachId)}`
      } else if (nextPath === ROUTES.MEMBER.MY_CLASS_DETAIL && state.classId) {
        resolvedPath = `/member/my-classes/${encodeURIComponent(state.classId)}`
      }

      const target = new URL(resolvedPath, window.location.origin)
      if (target.origin !== window.location.origin) return
      const url = target.pathname + target.search + target.hash
      const current = window.location.pathname + window.location.search + window.location.hash
      if (current !== url) {
        window.history.pushState({ scmsRouteState: state }, '', url)
      } else {
        window.history.replaceState({ ...window.history.state, scmsRouteState: state }, '', url)
      }
      setRouteState(readRouteState())
      setPathname(target.pathname)
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    },
    [],
  )

  useEffect(() => {
    const titleMap: Record<string, string> = {
      [ROUTES.PUBLIC.HOME]: 'Kinetra Sports Center — Tập luyện bứt phá | SCMS',
      [ROUTES.PUBLIC.PLANS]: 'Kinetra — Gói thành viên | SCMS',
      [ROUTES.PUBLIC.COACHES]: 'Kinetra — Đội ngũ Huấn luyện viên | SCMS',
      [ROUTES.PUBLIC.SUPPORT]: 'Kinetra — Hỗ trợ & Giải đáp | SCMS',
      [ROUTES.AUTH.LOGIN]: 'Kinetra — Đăng nhập | SCMS',
      [ROUTES.AUTH.REGISTER]: 'Kinetra — Đăng ký tài khoản | SCMS',
      [ROUTES.AUTH.ACTIVATE]: 'Kinetra — Kích hoạt tài khoản | SCMS',
      [ROUTES.AUTH.FORGOT_PASSWORD]: 'Kinetra — Quên mật khẩu | SCMS',
      [ROUTES.AUTH.CHANGE_PASSWORD]: 'Kinetra — Đổi mật khẩu | SCMS',
      [ROUTES.AUTH.LOGGED_OUT]: 'Kinetra — Đã đăng xuất | SCMS',
      [ROUTES.MEMBER.HOME]: 'Kinetra — Tổng quan tập luyện | SCMS',
      [ROUTES.MEMBER.PROFILE]: 'Kinetra — Hồ sơ cá nhân & PAR-Q+ | SCMS',
      [ROUTES.MEMBER.MEMBERSHIPS]: 'Kinetra — Gói thành viên của tôi | SCMS',
      [ROUTES.MEMBER.MEMBERSHIP_CHECKOUT]: 'Kinetra — Xác nhận mua gói | SCMS',
      [ROUTES.MEMBER.PAYMENT_QR]: 'Kinetra — Thanh toán VietQR | SCMS',
      [ROUTES.MEMBER.SCHEDULE]: 'Kinetra — Lịch học của tôi | SCMS',
      [ROUTES.MEMBER.MY_CLASSES]: 'Kinetra — Lớp của tôi & Tiến độ | SCMS',
      [ROUTES.MEMBER.HEALTH]: 'Kinetra — Sức khỏe & Chỉ số cơ thể | SCMS',
      [ROUTES.MEMBER.CANCELLED_CHOICE]: 'Kinetra — Chọn phương án lớp bị hủy | SCMS',
      [ROUTES.MEMBER.RECEIPTS]: 'Kinetra — Biên nhận của tôi | SCMS',
      [ROUTES.MEMBER.TRANSACTIONS]: 'Kinetra — Lịch sử giao dịch | SCMS',
      [ROUTES.SHARED.NOTIFICATIONS]: 'Kinetra — Thông báo của tôi | SCMS',
      [ROUTES.MEMBER.SUPPORT]: 'Kinetra — Phiếu hỗ trợ | SCMS',
      [ROUTES.PUBLIC.CLASSES]: 'Kinetra — Khám phá & Đăng ký lớp | SCMS',
      [ROUTES.MEMBER.CLASSES]: 'Kinetra — Khám phá & Đăng ký lớp | SCMS',
      [ROUTES.COACH.HOME]: 'Kinetra — Cổng Huấn luyện viên | SCMS',
      [ROUTES.COACH.SESSIONS]: 'Kinetra — Điểm danh, Kết quả & BTVN (C03) | SCMS',
      [ROUTES.COACH.PLANS]: 'Kinetra — Kế hoạch tập luyện (C04) | SCMS',
      [ROUTES.COACH.MEMBER_PROFILE]: 'Kinetra — Hồ sơ học viên (C06) | SCMS',
      [ROUTES.COACH.PROFILE]: 'Kinetra — Hồ sơ Huấn luyện viên | SCMS',
      [ROUTES.COACH.AI_RECOMMENDATIONS]: 'Kinetra — Gợi ý bài tập AI (C05) | SCMS',
      [ROUTES.RECEPTION.SUPPORT]: 'Kinetra — Hàng đợi phiếu hỗ trợ (R10) | SCMS',
      [ROUTES.RECEPTION.HOME]: 'Kinetra — Cổng Lễ tân | SCMS',
      [ROUTES.RECEPTION.COUNTER]: 'Kinetra — Phục vụ tại quầy',
      [ROUTES.RECEPTION.ATTENDANCE]: 'Kinetra — Điểm danh hộ buổi học (R09) | SCMS',
      [ROUTES.RECEPTION.ORDERS]: 'Kinetra — Đơn hàng & Biên nhận tại quầy (R07) | SCMS',
      [ROUTES.RECEPTION.NEEDS_ACTION]: 'Kinetra — Khoản tiền bất thường & Hoàn tiền (R08) | SCMS',
      [ROUTES.RECEPTION.CASH_SUMMARY]: 'Kinetra — Chốt quỹ tiền mặt cuối ngày (R11) | SCMS',
      [ROUTES.MANAGER.MEMBERSHIP_PLANS]: 'Kinetra — Gói thành viên (G05) | SCMS',
      [ROUTES.MANAGER.HOME]: 'Kinetra — Tổng quan Quản lý (G01) | SCMS',
      [ROUTES.MANAGER.MEMBERS]: 'Kinetra — Quản lý Thành viên | SCMS',
      [ROUTES.MANAGER.STAFF]: 'Kinetra — Quản lý Nhân sự | SCMS',
      [ROUTES.MANAGER.SPORTS]: 'Kinetra — Quản lý môn học (G06) | SCMS',
      [ROUTES.MANAGER.ROOMS]: 'Kinetra — Quản lý phòng tập (G07) | SCMS',
      [ROUTES.MANAGER.EQUIPMENT]: 'Kinetra — Danh mục thiết bị (G08) | SCMS',
      [ROUTES.MANAGER.COURSES]: 'Kinetra — Khóa học & đề cương (G09) | SCMS',
      [ROUTES.MANAGER.PERMISSIONS]: 'Kinetra — Phân quyền vai trò | SCMS',
      [ROUTES.MANAGER.REVIEWS]: 'Kinetra — Quản lý đánh giá lớp & HLV (G18) | SCMS',
      [ROUTES.MANAGER.REPORTS]: 'Kinetra — Báo cáo Quản lý (G15) | SCMS',
      [ROUTES.MANAGER.TRANSACTIONS]: 'Kinetra — Lịch sử giao dịch | SCMS',
      [ROUTES.MANAGER.AUDIT_LOGS]: 'Kinetra — Nhật ký thao tác (G16) | SCMS',
      [ROUTES.MANAGER.SETTINGS]: 'Kinetra — Cấu hình hệ thống (G17) | SCMS',
    }
    if (pathname.startsWith('/classes/')) {
      document.title = 'Kinetra — Chi tiết lớp học | SCMS'
    } else if (pathname.startsWith('/coaches/')) {
      document.title = 'Kinetra — Hồ sơ Huấn luyện viên | SCMS'
    } else if (pathname.startsWith('/member/my-classes/')) {
      document.title = 'Kinetra — Tiến độ lớp học | SCMS'
    } else if (titleMap[pathname]) {
      document.title = titleMap[pathname]
    }
  }, [pathname])

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname)
      setPrefillEmail('')
      setRouteState(readRouteState())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (lastLogoutReason !== LOGOUT_REASON.SessionExpired || window.location.pathname === ROUTES.AUTH.LOGIN) return
    returnAfterExpiry.current = {
      url: window.location.pathname + window.location.search + window.location.hash,
      state: readRouteState(),
      userId: lastUserId.current,
    }
    const timer = window.setTimeout(() => navigate(ROUTES.AUTH.LOGIN), 0)
    return () => window.clearTimeout(timer)
  }, [lastLogoutReason, navigate])

  const resumeExpiredSession = useCallback((next: LoginResponse) => {
    const target = returnAfterExpiry.current
    returnAfterExpiry.current = null
    if (!target || target.userId !== next.user.id) return false
    navigate(target.url, target.state)
    return true
  }, [navigate])

  const handleLoggedOut = useCallback((reason: LogoutReason) => {
    if (reason !== LOGOUT_REASON.SessionExpired) {
      returnAfterExpiry.current = null
      navigate(ROUTES.AUTH.LOGGED_OUT)
    }
  }, [navigate])

  const handleStartDemoSession = useCallback(() => {
    setSession(createPreviewMemberSession())
    navigate(ROUTES.MEMBER.HOME)
  }, [navigate, setSession])

  // UC03 Alt 2 & UC06 R3: Staff with temporary password cannot access any other page until changed
  if (session?.mustChangePassword) {
    return <ChangePasswordPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />
  }

  const classIdFromPath = getDetailId(pathname, '/classes/')
  if (classIdFromPath) {
    return (
      <ClassDetailPage
        classId={classIdFromPath}
        onNavigate={navigate}
        onLoggedOut={handleLoggedOut}
      />
    )
  }

  const coachIdFromPath = getDetailId(pathname, '/coaches/')
  if (coachIdFromPath) {
    return (
      <CoachDetailPage
        coachId={coachIdFromPath}
        onNavigate={navigate}
      />
    )
  }

  const memberClassId = getDetailId(pathname, '/member/my-classes/')
  const isMemberRoute = pathname !== ROUTES.MEMBER.CLASSES &&
    (Boolean(memberClassId) || Object.values<string>(ROUTES.MEMBER).includes(pathname))
  if (session && isMemberRoute && session.user.role !== USER_ROLE.Member) {
    return <ErrorPage status={403} onNavigate={navigate} />
  }

  if (memberClassId) {
    if (!isAuthenticated) {
      return <LoginPage onNavigate={navigate} />
    }
    return (
      <MyClassDetailPage
        classId={memberClassId}
        onNavigate={navigate}
        onLoggedOut={handleLoggedOut}
      />
    )
  }

  switch (pathname) {
    case ROUTES.SHARED.FORBIDDEN:
      return <ErrorPage status={403} onNavigate={navigate} />

    case ROUTES.SHARED.SERVER_ERROR:
      return <ErrorPage status={500} onNavigate={navigate} />

    case ROUTES.AUTH.REGISTER:
      return <RegisterPage initialEmail={prefillEmail} onNavigate={navigate} />

    case ROUTES.AUTH.ACTIVATE:
      return <ActivateAccountPage initialEmail={prefillEmail} onNavigate={navigate} />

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

    case ROUTES.PUBLIC.HOME:
      return <LandingPage onNavigate={navigate} />

    case ROUTES.PUBLIC.PLANS:
      return <MembershipPlansPage onNavigate={navigate} />

    case ROUTES.PUBLIC.COACHES:
      return <CoachesPage onNavigate={navigate} />

    case ROUTES.PUBLIC.COACH_DETAIL:
      return <CoachDetailPage coachId={routeState.coachId} onNavigate={navigate} />

    case ROUTES.PUBLIC.SUPPORT:
      return <PublicSupportPage onNavigate={navigate} />

    case ROUTES.PUBLIC.CLASSES:
    case ROUTES.MEMBER.CLASSES:
      return (
        <CatalogPage
          initialSport={routeState.sport}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.PUBLIC.CLASS_DETAIL:
      return (
        <ClassDetailPage
          classId={routeState.classId}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.PROFILE:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <MemberProfilePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.MY_CLASSES:
    case ROUTES.MEMBER.MY_CLASS_DETAIL:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return (
        <MyClassDetailPage
          classId={routeState.classId}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.HEALTH:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <HealthMetricsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.CANCELLED_CHOICE:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return (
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
      return (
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
      return <MyReceiptsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.TRANSACTIONS:
      if (!session) return <LoginPage onNavigate={navigate} />
      return <TransactionHistoryPage key={session.signInId} portal="member" onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.SHARED.NOTIFICATIONS:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <NotificationsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.SUPPORT:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <MySupportTicketsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.HOME:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <MemberHomePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.MEMBERSHIPS:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return <MyMembershipsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.MEMBERSHIP_CHECKOUT:
      if (!isAuthenticated) {
        return <LoginPage onNavigate={navigate} />
      }
      return (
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
      return (
        <QrPaymentPage
          orderId={routeState.orderId}
          membershipOnly={routeState.orderType === 'MEMBERSHIP'}
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MANAGER.MEMBERS:
    case ROUTES.MANAGER.STAFF:
    case ROUTES.MANAGER.SPORTS:
    case ROUTES.MANAGER.ROOMS:
    case ROUTES.MANAGER.EQUIPMENT:
    case ROUTES.MANAGER.COURSES:
    case ROUTES.MANAGER.PERMISSIONS:
    case ROUTES.MANAGER.MEMBERSHIP_PLANS:
    case ROUTES.MANAGER.REVIEWS:
    case ROUTES.MANAGER.REPORTS:
    case ROUTES.MANAGER.TRANSACTIONS:
    case ROUTES.MANAGER.AUDIT_LOGS:
    case ROUTES.MANAGER.SETTINGS:
    case ROUTES.RECEPTION.HOME:
    case ROUTES.RECEPTION.COUNTER:
    case ROUTES.RECEPTION.ATTENDANCE:
    case ROUTES.RECEPTION.SUPPORT:
    case ROUTES.RECEPTION.ORDERS:
    case ROUTES.RECEPTION.NEEDS_ACTION:
    case ROUTES.RECEPTION.CASH_SUMMARY:
    case ROUTES.COACH.HOME:
    case ROUTES.COACH.SESSIONS:
    case ROUTES.COACH.PLANS:
    case ROUTES.COACH.MEMBER_PROFILE:
    case ROUTES.COACH.PROFILE:
    case ROUTES.COACH.AI_RECOMMENDATIONS:
    case ROUTES.MANAGER.HOME: {
      const staffRoute = internalRoutes.find((route) => route.path === pathname)
      if (!staffRoute) return <ErrorPage status={404} onNavigate={navigate} />
      if (!session) return <LoginPage onNavigate={navigate} />
      const Page = managementPages[pathname as keyof typeof managementPages]
      let content = Page ? <Page /> : (
        <h1 className="font-display text-[28px] font-bold leading-tight sm:text-[36px]">
          Xin chào, {session.user.fullName}
        </h1>
      )
      if (pathname === ROUTES.COACH.HOME) {
        content = (
          <>
            {content}
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="primary"
                onClick={() => navigate(ROUTES.COACH.SESSIONS)}>
                ĐIỂM DANH &amp; KẾT QUẢ (C03)
              </Button>
              <Button type="button" variant="secondary"
                onClick={() => navigate(ROUTES.COACH.PLANS)}>
                KẾ HOẠCH TẬP LUYỆN (C04)
              </Button>
              <Button type="button" variant="secondary"
                onClick={() => navigate(ROUTES.COACH.MEMBER_PROFILE)}>
                HỒ SƠ HỌC VIÊN (C06)
              </Button>
              <Button type="button" variant="secondary"
                onClick={() => navigate(ROUTES.COACH.AI_RECOMMENDATIONS)}>
                GỢI Ý BÀI TẬP AI (C05)
              </Button>
            </div>
          </>
        )
      } else if (pathname === ROUTES.RECEPTION.HOME) {
        content = (
          <>
            {content}
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="primary"
                onClick={() => navigate(ROUTES.RECEPTION.ORDERS)}>
                ĐƠN &amp; BIÊN NHẬN (R07)
              </Button>
              <Button type="button" variant="secondary"
                onClick={() => navigate(ROUTES.RECEPTION.NEEDS_ACTION)}>
                CẦN XỬ LÝ / HOÀN TIỀN (R08)
              </Button>
              <Button type="button" variant="secondary"
                onClick={() => navigate(ROUTES.RECEPTION.CASH_SUMMARY)}>
                CHỐT QUỸ NGÀY (R11)
              </Button>
              <Button type="button" variant="secondary"
                onClick={() => navigate(ROUTES.RECEPTION.ATTENDANCE)}>
                ĐIỂM DANH HỘ (R09)
              </Button>
            </div>
          </>
        )
      } else if (pathname === ROUTES.RECEPTION.COUNTER) {
        content = <CounterPage permissions={session.user.permissions} onNavigate={navigate} />
      } else if (pathname === ROUTES.RECEPTION.ORDERS && routeState.orderId) {
        content = <DeskOrderDetail key={routeState.orderId} id={routeState.orderId}
          canIssue={session.user.role === USER_ROLE.Manager || session.user.permissions.includes('payment.qr')} />
      } else if (pathname === ROUTES.RECEPTION.ORDERS) {
        content = (
          <ReceptionOrdersReceiptsPage
            initialTab={routeState.tab === 'invoices' ? 'invoices' : 'orders'}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.RECEPTION.NEEDS_ACTION) {
        content = (
          <ReceptionNeedsActionPage
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.RECEPTION.CASH_SUMMARY) {
        content = (
          <ReceptionCashSummaryPage
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.COACH.SESSIONS) {
        content = (
          <SessionTrainingWorkspacePage
            mode="coach"
            initialClassId={routeState.classId}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.RECEPTION.ATTENDANCE) {
        content = (
          <SessionTrainingWorkspacePage
            mode="reception"
            initialClassId={routeState.classId}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.COACH.PLANS) {
        content = (
          <CoachTrainingPlansPage
            initialClassId={routeState.classId}
            highlightPlanId={routeState.highlightPlanId}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.COACH.PROFILE) {
        content = <CoachProfilePage key={session.signInId} userId={session.user.id} />
      } else if (pathname === ROUTES.COACH.MEMBER_PROFILE) {
        content = (
          <CoachMemberProfilePage
            initialClassId={routeState.classId}
            initialMemberId={routeState.memberId}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.COACH.AI_RECOMMENDATIONS) {
        content = (
          <CoachAiRecommendationPage
            initialClassId={routeState.classId}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.MANAGER.REVIEWS) {
        content = <ManagerReviewsPage />
      } else if (pathname === ROUTES.MANAGER.HOME) {
        content = (
          <ManagerDashboardPage
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.MANAGER.TRANSACTIONS) {
        content = <TransactionHistoryPage key={session.signInId} portal="manager" onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (pathname === ROUTES.MANAGER.REPORTS) {
        const tabParam = routeState.tab
        const initialTab: ReportTabType =
          tabParam === 'classes' || tabParam === 'revenue' || tabParam === 'attendance'
            ? tabParam
            : 'members'
        content = (
          <ManagerReportsPage
            initialTab={initialTab}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.MANAGER.AUDIT_LOGS) {
        content = (
          <AuditLogsPage
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.MANAGER.SETTINGS) {
        content = (
          <SystemSettingsPage
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      }
      return (
        <InternalPortalRoute key={session.user.id} session={session} route={staffRoute}
          onNavigate={navigate} onLoggedOut={handleLoggedOut}>
          {content}
        </InternalPortalRoute>
      )
    }

    case ROUTES.AUTH.LOGIN:
      return <LoginPage onNavigate={navigate} onResumeSession={resumeExpiredSession} />

    case ROUTES.SHARED.NOT_FOUND:
    default:
      return <ErrorPage status={404} onNavigate={navigate} />
  }
}
