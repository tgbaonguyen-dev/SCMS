import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { PageLoadingSkeleton } from '@/components/ui/Skeleton'
import { internalRoutes } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import {
  LOGOUT_REASON,
  USER_ROLE,
  type LoginResponse,
  type LogoutReason,
} from '@/features/auth/types/auth.types'
import type { ReportTabType } from '@/features/reporting/types/manager.types'
import { useAuth } from '@/hooks/useAuth'
import { ErrorPage } from '@/pages/shared/ErrorPage'
import { InternalPortalRoute } from './InternalPortalRoute'

const CoachHomePage = lazy(() => import('@/pages/coach/CoachHomePage').then(m => ({ default: m.CoachHomePage })))
const ReceptionHomePage = lazy(() => import('@/pages/reception/ReceptionHomePage').then(m => ({ default: m.ReceptionHomePage })))
const CounterPage = lazy(() => import('@/pages/reception/CounterPage').then(m => ({ default: m.CounterPage })))
const DeskOrderDetail = lazy(() => import('@/pages/reception/CounterPage').then(m => ({ default: m.DeskOrderDetail })))
const TransactionHistoryPage = lazy(() => import('@/pages/shared/TransactionHistoryPage').then(m => ({ default: m.TransactionHistoryPage })))
const ActivateAccountPage = lazy(() =>
  import('@/pages/auth/ActivateAccountPage').then((m) => ({ default: m.ActivateAccountPage })),
)
const ChangePasswordPage = lazy(() =>
  import('@/pages/auth/ChangePasswordPage').then((m) => ({ default: m.ChangePasswordPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
)
const LoginPage = lazy(() =>
  import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('@/pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const CoachAiRecommendationPage = lazy(() =>
  import('@/pages/coach/CoachAiRecommendationPage').then((m) => ({
    default: m.CoachAiRecommendationPage,
  })),
)
const CoachClassDetailPage = lazy(() =>
  import('@/pages/coach/CoachClassDetailPage').then((m) => ({ default: m.CoachClassDetailPage })),
)
const CoachSupportTicketsPage = lazy(() =>
  import('@/pages/coach/CoachSupportTicketsPage').then((m) => ({ default: m.CoachSupportTicketsPage })),
)
const CoachClassesPage = lazy(() =>
  import('@/pages/coach/CoachClassesPage').then((m) => ({ default: m.CoachClassesPage })),
)
const CoachSchedulePage = lazy(() =>
  import('@/pages/coach/CoachSchedulePage').then((m) => ({ default: m.CoachSchedulePage })),
)
const CoachMemberProfilePage = lazy(() =>
  import('@/pages/coach/CoachMemberProfilePage').then((m) => ({
    default: m.CoachMemberProfilePage,
  })),
)
const CoachTrainingPlansPage = lazy(() =>
  import('@/pages/coach/CoachTrainingPlansPage').then((m) => ({
    default: m.CoachTrainingPlansPage,
  })),
)
const SessionTrainingWorkspacePage = lazy(() =>
  import('@/pages/coach/SessionTrainingWorkspacePage').then((m) => ({
    default: m.SessionTrainingWorkspacePage,
  })),
)
const AuditLogsPage = lazy(() =>
  import('@/pages/manager/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
)
const CenterSchedulePage = lazy(() =>
  import('@/pages/manager/CenterSchedulePage').then((m) => ({ default: m.CenterSchedulePage })),
)
const ClassesManagePage = lazy(() =>
  import('@/pages/manager/ClassesManagePage').then((m) => ({ default: m.ClassesManagePage })),
)
const ClassManageDetailPage = lazy(() =>
  import('@/pages/manager/ClassManageDetailPage').then((m) => ({ default: m.ClassManageDetailPage })),
)
const CreateClassPage = lazy(() =>
  import('@/pages/manager/CreateClassPage').then((m) => ({ default: m.CreateClassPage })),
)
const CoursesManagePage = lazy(() =>
  import('@/pages/manager/CoursesManagePage').then((m) => ({ default: m.CoursesManagePage })),
)
const HolidayClosuresPage = lazy(() =>
  import('@/pages/manager/HolidayClosuresPage').then((m) => ({ default: m.HolidayClosuresPage })),
)
const RoomClosuresPage = lazy(() =>
  import('@/pages/manager/RoomClosuresPage').then((m) => ({ default: m.RoomClosuresPage })),
)
const EquipmentCatalogPage = lazy(() =>
  import('@/pages/manager/EquipmentCatalogPage').then((m) => ({
    default: m.EquipmentCatalogPage,
  })),
)
const ManagerDashboardPage = lazy(() =>
  import('@/pages/manager/ManagerDashboardPage').then((m) => ({
    default: m.ManagerDashboardPage,
  })),
)
const ManagerReportsPage = lazy(() =>
  import('@/pages/manager/ManagerReportsPage').then((m) => ({ default: m.ManagerReportsPage })),
)
const ManagerReviewsPage = lazy(() =>
  import('@/pages/manager/ManagerReviewsPage').then((m) => ({ default: m.ManagerReviewsPage })),
)
const MembershipPlansManagePage = lazy(() =>
  import('@/pages/manager/MembershipPlansManagePage').then((m) => ({
    default: m.MembershipPlansManagePage,
  })),
)
const MembersManagementPage = lazy(() =>
  import('@/pages/manager/MembersManagementPage').then((m) => ({
    default: m.MembersManagementPage,
  })),
)
const RbacPermissionsPage = lazy(() =>
  import('@/pages/manager/RbacPermissionsPage').then((m) => ({ default: m.RbacPermissionsPage })),
)
const RoomsManagePage = lazy(() =>
  import('@/pages/manager/RoomsManagePage').then((m) => ({ default: m.RoomsManagePage })),
)
const SportsManagePage = lazy(() =>
  import('@/pages/manager/SportsManagePage').then((m) => ({ default: m.SportsManagePage })),
)
const StaffManagementPage = lazy(() =>
  import('@/pages/manager/StaffManagementPage').then((m) => ({ default: m.StaffManagementPage })),
)
const SystemSettingsPage = lazy(() =>
  import('@/pages/manager/SystemSettingsPage').then((m) => ({ default: m.SystemSettingsPage })),
)
const BuyMembershipConfirmPage = lazy(() =>
  import('@/pages/member/BuyMembershipConfirmPage').then((m) => ({
    default: m.BuyMembershipConfirmPage,
  })),
)
const CancelledClassChoicePage = lazy(() =>
  import('@/pages/member/CancelledClassChoicePage').then((m) => ({
    default: m.CancelledClassChoicePage,
  })),
)
const HealthMetricsPage = lazy(() =>
  import('@/pages/member/HealthMetricsPage').then((m) => ({ default: m.HealthMetricsPage })),
)
const MemberHomePage = lazy(() =>
  import('@/pages/member/MemberHomePage').then((m) => ({ default: m.MemberHomePage })),
)
const MemberProfilePage = lazy(() =>
  import('@/pages/member/MemberProfilePage').then((m) => ({ default: m.MemberProfilePage })),
)
const MyClassDetailPage = lazy(() =>
  import('@/pages/member/MyClassDetailPage').then((m) => ({ default: m.MyClassDetailPage })),
)
const MyMembershipsPage = lazy(() =>
  import('@/pages/member/MyMembershipsPage').then((m) => ({ default: m.MyMembershipsPage })),
)
const MyReceiptsPage = lazy(() =>
  import('@/pages/member/MyReceiptsPage').then((m) => ({ default: m.MyReceiptsPage })),
)
const MyPendingOrdersPage = lazy(() =>
  import('@/pages/member/MyPendingOrdersPage').then((m) => ({ default: m.MyPendingOrdersPage })),
)
const MySchedulePage = lazy(() =>
  import('@/pages/member/MySchedulePage').then((m) => ({ default: m.MySchedulePage })),
)
const MySupportTicketsPage = lazy(() =>
  import('@/pages/member/MySupportTicketsPage').then((m) => ({
    default: m.MySupportTicketsPage,
  })),
)
const QrPaymentPage = lazy(() =>
  import('@/pages/member/QrPaymentPage').then((m) => ({ default: m.QrPaymentPage })),
)
const CatalogPage = lazy(() =>
  import('@/pages/public/CatalogPage').then((m) => ({ default: m.CatalogPage })),
)
const ClassDetailPage = lazy(() =>
  import('@/pages/public/ClassDetailPage').then((m) => ({ default: m.ClassDetailPage })),
)
const CoachDetailPage = lazy(() =>
  import('@/pages/public/CoachDetailPage').then((m) => ({ default: m.CoachDetailPage })),
)
const CoachesPage = lazy(() =>
  import('@/pages/public/CoachesPage').then((m) => ({ default: m.CoachesPage })),
)
const LandingPage = lazy(() =>
  import('@/pages/public/LandingPage').then((m) => ({ default: m.LandingPage })),
)
const MembershipPlansPage = lazy(() =>
  import('@/pages/public/MembershipPlansPage').then((m) => ({ default: m.MembershipPlansPage })),
)
const PublicSupportPage = lazy(() =>
  import('@/pages/public/PublicSupportPage').then((m) => ({ default: m.PublicSupportPage })),
)
const ReceptionReportsPage = lazy(() =>
  import('@/pages/reception/ReceptionReportsPage').then((m) => ({ default: m.ReceptionReportsPage })),
)
const CoachReportsPage = lazy(() =>
  import('@/pages/coach/CoachReportsPage').then((m) => ({ default: m.CoachReportsPage })),
)
const ReceptionCashSummaryPage = lazy(() =>
  import('@/pages/reception/ReceptionCashSummaryPage').then((m) => ({
    default: m.ReceptionCashSummaryPage,
  })),
)
const ReceptionNeedsActionPage = lazy(() =>
  import('@/pages/reception/ReceptionNeedsActionPage').then((m) => ({
    default: m.ReceptionNeedsActionPage,
  })),
)
const ReceptionOrdersReceiptsPage = lazy(() =>
  import('@/pages/reception/ReceptionOrdersReceiptsPage').then((m) => ({
    default: m.ReceptionOrdersReceiptsPage,
  })),
)
const SupportQueuePage = lazy(() =>
  import('@/pages/reception/SupportQueuePage').then((m) => ({ default: m.SupportQueuePage })),
)
const NotificationsPage = lazy(() =>
  import('@/pages/shared/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
)

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#070708] px-6 py-10 lg:px-[48px]">
      <div className="mx-auto max-w-[1360px]">
        <PageLoadingSkeleton label="Đang tải trang…" />
      </div>
    </div>
  )
}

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
  [ROUTES.MANAGER.SPORTS]: SportsManagePage,
  [ROUTES.MANAGER.ROOMS]: RoomsManagePage,
  [ROUTES.MANAGER.EQUIPMENT]: EquipmentCatalogPage,
  [ROUTES.MANAGER.COURSES]: CoursesManagePage,
  [ROUTES.MANAGER.ROOM_CLOSURES]: RoomClosuresPage,
  [ROUTES.MANAGER.HOLIDAY_CLOSURES]: HolidayClosuresPage,
  [ROUTES.MANAGER.STAFF]: StaffManagementPage,
  [ROUTES.MANAGER.PERMISSIONS]: RbacPermissionsPage,
  [ROUTES.MANAGER.MEMBERSHIP_PLANS]: MembershipPlansManagePage,
  [ROUTES.MANAGER.SUPPORT]: SupportQueuePage,
  [ROUTES.RECEPTION.SUPPORT]: SupportQueuePage,
  [ROUTES.MANAGER.SCHEDULE]: CenterSchedulePage,
} as const

export function AppRouter() {
  const { session, isAuthenticated, lastLogoutReason } = useAuth()
  const [pathname, setPathname] = useState<string>(() => window.location.pathname)
  const [lookupVisit, setLookupVisit] = useState(0)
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
      if (nextPath === ROUTES.MEMBER.MEMBERSHIP_CHECKOUT && state.planId) {
        target.searchParams.set('planId', state.planId)
      }
      const url = target.pathname + target.search + target.hash
      const current = window.location.pathname + window.location.search + window.location.hash
      if (current !== url) {
        const returnList = window.history.state?.listState ? window.location.pathname : undefined
        window.history.pushState({ scmsRouteState: state, returnList }, '', url)
      } else {
        if (url === ROUTES.RECEPTION.COUNTER) setLookupVisit(visit => visit + 1)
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
      [ROUTES.MEMBER.HOME]: 'Kinetra — Tổng quan tập luyện | SCMS',
      [ROUTES.MEMBER.PROFILE]: 'Kinetra — Hồ sơ cá nhân & PAR-Q+ | SCMS',
      [ROUTES.MEMBER.MEMBERSHIPS]: 'Kinetra — Gói thành viên của tôi | SCMS',
      [ROUTES.MEMBER.MEMBERSHIP_CHECKOUT]: 'Kinetra — Xác nhận mua gói | SCMS',
      [ROUTES.MEMBER.PAYMENT_QR]: 'Kinetra — Thanh toán VietQR | SCMS',
      [ROUTES.MEMBER.SCHEDULE]: 'Kinetra — Lịch học của tôi | SCMS',
      [ROUTES.MEMBER.MY_CLASSES]: 'Kinetra — Lớp của tôi & Tiến độ | SCMS',
      [ROUTES.MEMBER.HEALTH]: 'Kinetra — Sức khỏe & Chỉ số cơ thể | SCMS',
      [ROUTES.MEMBER.CANCELLED_CHOICE]: 'Kinetra — Chọn phương án lớp bị hủy | SCMS',
      [ROUTES.MEMBER.PENDING_ORDERS]: 'Kinetra — Đơn chờ thanh toán | SCMS',
      [ROUTES.MEMBER.RECEIPTS]: 'Kinetra — Biên nhận của tôi | SCMS',
      [ROUTES.MEMBER.TRANSACTIONS]: 'Kinetra — Lịch sử giao dịch | SCMS',
      [ROUTES.SHARED.NOTIFICATIONS]: 'Kinetra — Thông báo của tôi | SCMS',
      [ROUTES.MEMBER.SUPPORT]: 'Kinetra — Phiếu hỗ trợ | SCMS',
      [ROUTES.PUBLIC.CLASSES]: 'Kinetra — Khám phá & Đăng ký lớp | SCMS',
      [ROUTES.MEMBER.CLASSES]: 'Kinetra — Khám phá & Đăng ký lớp | SCMS',
      [ROUTES.COACH.HOME]: 'Kinetra — Tổng quan Huấn luyện viên | SCMS',
      '/coach/schedule': 'Kinetra — Lịch dạy | SCMS',
      [ROUTES.COACH.CLASSES]: 'Kinetra — Lớp phụ trách | SCMS',
      [ROUTES.COACH.SESSIONS]: 'Kinetra — Điểm danh, Kết quả & BTVN | SCMS',
      [ROUTES.COACH.PLANS]: 'Kinetra — Kế hoạch tập luyện | SCMS',
      [ROUTES.COACH.MEMBER_PROFILE]: 'Kinetra — Hồ sơ học viên | SCMS',
      [ROUTES.COACH.AI_RECOMMENDATIONS]: 'Kinetra — Gợi ý bài tập AI | SCMS',
      [ROUTES.RECEPTION.SUPPORT]: 'Kinetra — Hàng đợi phiếu hỗ trợ | SCMS',
      [ROUTES.RECEPTION.HOME]: 'Kinetra — Cổng Lễ tân | SCMS',
      [ROUTES.RECEPTION.COUNTER]: routeState.register === '1' ? 'Kinetra — Đăng ký học viên mới | SCMS' : 'Kinetra — Tìm học viên | SCMS',
      [ROUTES.RECEPTION.ORDERS]: 'Kinetra — Đơn hàng & Biên nhận tại quầy | SCMS',
      [ROUTES.RECEPTION.NEEDS_ACTION]: 'Kinetra — Đối soát | SCMS',
      [ROUTES.RECEPTION.CASH_SUMMARY]: 'Kinetra — Chốt quỹ tiền mặt cuối ngày | SCMS',
      [ROUTES.MANAGER.MEMBERSHIP_PLANS]: 'Kinetra — Gói thành viên | SCMS',
      [ROUTES.MANAGER.HOME]: 'Kinetra — Tổng quan Quản lý | SCMS',
      [ROUTES.MANAGER.MEMBERS]: 'Kinetra — Quản lý Thành viên | SCMS',
      [ROUTES.MANAGER.STAFF]: 'Kinetra — Quản lý Nhân sự | SCMS',
      [ROUTES.MANAGER.SPORTS]: 'Kinetra — Quản lý môn học | SCMS',
      [ROUTES.MANAGER.ROOMS]: 'Kinetra — Quản lý phòng tập | SCMS',
      [ROUTES.MANAGER.EQUIPMENT]: 'Kinetra — Danh mục thiết bị | SCMS',
      [ROUTES.MANAGER.COURSES]: 'Kinetra — Khóa học & đề cương | SCMS',
      [ROUTES.MANAGER.ROOM_CLOSURES]: 'Kinetra — Khóa phòng tập | SCMS',
      [ROUTES.MANAGER.HOLIDAY_CLOSURES]: 'Kinetra — Ngày nghỉ lễ | SCMS',
      [ROUTES.MANAGER.PERMISSIONS]: 'Kinetra — Phân quyền vai trò | SCMS',
      [ROUTES.MANAGER.REVIEWS]: 'Kinetra — Quản lý đánh giá lớp & HLV | SCMS',
      [ROUTES.MANAGER.CLASSES]: 'Kinetra — Quản lý lớp học | SCMS',
      [ROUTES.MANAGER.CLASS_NEW]: 'Kinetra — Tạo lớp học | SCMS',
      [ROUTES.MANAGER.SCHEDULE]: 'Kinetra — Lịch trung tâm | SCMS',
      [ROUTES.MANAGER.TRANSACTIONS]: 'Kinetra — Lịch sử giao dịch & hoàn tiền | SCMS',
      [ROUTES.MANAGER.NEEDS_ACTION]: 'Kinetra — Đối soát | SCMS',
      [ROUTES.MANAGER.SUPPORT]: 'Kinetra — Hàng đợi phiếu hỗ trợ | SCMS',
      [ROUTES.MANAGER.REPORTS]: 'Kinetra — Báo cáo Quản lý | SCMS',
      [ROUTES.RECEPTION.REPORTS]: 'Kinetra — Báo cáo Lễ tân | SCMS',
      [ROUTES.COACH.REPORTS]: 'Kinetra — Báo cáo lớp của tôi | SCMS',
      [ROUTES.COACH.SUPPORT]: 'Kinetra — Phiếu đã gửi | SCMS',
      [ROUTES.MANAGER.AUDIT_LOGS]: 'Kinetra — Nhật ký thao tác | SCMS',
      [ROUTES.MANAGER.SETTINGS]: 'Kinetra — Cấu hình hệ thống | SCMS',
    }
    if (pathname.startsWith('/classes/')) {
      document.title = 'Kinetra — Chi tiết lớp học | SCMS'
    } else if (pathname.startsWith('/coaches/')) {
      document.title = 'Kinetra — Hồ sơ Huấn luyện viên | SCMS'
    } else if (pathname.startsWith(`${ROUTES.MANAGER.CLASSES}/`) && pathname !== ROUTES.MANAGER.CLASS_NEW) {
      document.title = 'Kinetra — Chi tiết quản lý lớp | SCMS'
    } else if (pathname.startsWith(`${ROUTES.COACH.CLASSES}/`)) {
      document.title = 'Kinetra — Chi tiết lớp của tôi | SCMS'
    } else if (pathname.startsWith('/member/my-classes/')) {
      document.title = 'Kinetra — Tiến độ lớp học | SCMS'
    } else if (titleMap[pathname]) {
      document.title = titleMap[pathname]
    }
  }, [pathname, routeState.register])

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
    if (reason === LOGOUT_REASON.EmailChanged) {
      returnAfterExpiry.current = null
      navigate(ROUTES.AUTH.LOGIN)
      return
    }
    if (reason !== LOGOUT_REASON.SessionExpired) {
      returnAfterExpiry.current = null
      navigate(ROUTES.PUBLIC.HOME)
    }
  }, [navigate])

  const currentUrl = pathname + window.location.search

  const renderRoute = () => {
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
  const enrollmentResolveMatch = pathname.match(/^\/member\/enrollments\/([^/]+)\/resolve$/)
  const isMemberRoute = pathname !== ROUTES.MEMBER.CLASSES &&
    (Boolean(memberClassId) || Boolean(enrollmentResolveMatch) || Object.values<string>(ROUTES.MEMBER).includes(pathname))
  if (session && isMemberRoute && session.user.role !== USER_ROLE.Member) {
    return <ErrorPage status={403} onNavigate={navigate} />
  }

  if (memberClassId) {
    if (!isAuthenticated) {
      return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
    }
    return (
      <MyClassDetailPage
        key={memberClassId} classId={memberClassId}
        onNavigate={navigate}
        onLoggedOut={handleLoggedOut}
      />
    )
  }

  if (enrollmentResolveMatch) {
    if (!isAuthenticated) {
      return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
    }
    let resolvedNoticeId = enrollmentResolveMatch[1]
    try {
      resolvedNoticeId = decodeURIComponent(enrollmentResolveMatch[1])
    } catch {
      // keep raw segment
    }
    return (
      <CancelledClassChoicePage
        noticeId={resolvedNoticeId}
        onNavigate={navigate}
        onLoggedOut={handleLoggedOut}
      />
    )
  }

  // `/manager/classes/new` and `/manager/classes/{id}` share the class list's access rule and menu entry.
  const classSegment = getDetailId(pathname, `${ROUTES.MANAGER.CLASSES}/`)
  const classDetailId = classSegment && /^[1-9]\d{0,8}$/.test(classSegment) ? classSegment : undefined
  const coachClassSegment = getDetailId(pathname, `${ROUTES.COACH.CLASSES}/`)
  const coachClassId = coachClassSegment && /^[1-9]\d{0,8}$/.test(coachClassSegment) ? coachClassSegment : undefined
  const routePath = classDetailId || pathname === ROUTES.MANAGER.CLASS_NEW ? ROUTES.MANAGER.CLASSES
    : coachClassId ? ROUTES.COACH.CLASSES : pathname

  switch (routePath) {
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
      if (!isAuthenticated) {
        return (
          <LoginPage
            returnTo={ROUTES.AUTH.CHANGE_PASSWORD}
            onNavigate={navigate}
            onResumeSession={resumeExpiredSession}
          />
        )
      }
      return <ChangePasswordPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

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
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <MemberProfilePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.MY_CLASSES:
    case ROUTES.MEMBER.MY_CLASS_DETAIL:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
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
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <HealthMetricsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.CANCELLED_CHOICE:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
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
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      // Older links opened the pending orders as a tab of the schedule.
      if (routeState.tab === 'pending') {
        return <MyPendingOrdersPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      }
      return (
        <MySchedulePage
          initialClassId={routeState.classId}
          initialTab={
            routeState.tab === 'day' ||
            routeState.tab === 'month' ||
            routeState.tab === 'list'
              ? routeState.tab
              : 'week'
          }
          onNavigate={navigate}
          onLoggedOut={handleLoggedOut}
        />
      )

    case ROUTES.MEMBER.PENDING_ORDERS:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <MyPendingOrdersPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.RECEIPTS:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <MyReceiptsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.TRANSACTIONS:
      if (!isAuthenticated || !session) return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      return <TransactionHistoryPage key={session.signInId} portal="member" onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.SHARED.NOTIFICATIONS:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <NotificationsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.SUPPORT:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <MySupportTicketsPage key={currentUrl} onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.HOME:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <MemberHomePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.MEMBERSHIPS:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      }
      return <MyMembershipsPage onNavigate={navigate} onLoggedOut={handleLoggedOut} />

    case ROUTES.MEMBER.MEMBERSHIP_CHECKOUT:
      if (!isAuthenticated) {
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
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
        return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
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
    case ROUTES.MANAGER.ROOM_CLOSURES:
    case ROUTES.MANAGER.HOLIDAY_CLOSURES:
    case ROUTES.MANAGER.CLASSES:
    case ROUTES.MANAGER.SCHEDULE:
    case ROUTES.MANAGER.PERMISSIONS:
    case ROUTES.MANAGER.MEMBERSHIP_PLANS:
    case ROUTES.MANAGER.REVIEWS:
    case ROUTES.MANAGER.REPORTS:
    case ROUTES.MANAGER.TRANSACTIONS:
    case ROUTES.MANAGER.NEEDS_ACTION:
    case ROUTES.MANAGER.SUPPORT:
    case ROUTES.MANAGER.AUDIT_LOGS:
    case ROUTES.MANAGER.SETTINGS:
    case ROUTES.RECEPTION.HOME:
    case ROUTES.RECEPTION.COUNTER:
    case ROUTES.RECEPTION.SUPPORT:
    case ROUTES.RECEPTION.ORDERS:
    case ROUTES.RECEPTION.NEEDS_ACTION:
    case ROUTES.RECEPTION.CASH_SUMMARY:
    case ROUTES.RECEPTION.REPORTS:
    case ROUTES.COACH.REPORTS:
    case ROUTES.COACH.SUPPORT:
    case ROUTES.COACH.HOME:
    case '/coach/schedule':
    case ROUTES.COACH.CLASSES:
    case ROUTES.COACH.SESSIONS:
    case ROUTES.COACH.PLANS:
    case ROUTES.COACH.MEMBER_PROFILE:
    case ROUTES.COACH.AI_RECOMMENDATIONS:
    case ROUTES.MANAGER.HOME: {
      const staffRoute = internalRoutes.find((route) => route.path === routePath)
      if (!staffRoute) return <ErrorPage status={404} onNavigate={navigate} />
      if (!session) return <LoginPage returnTo={currentUrl} onNavigate={navigate} onResumeSession={resumeExpiredSession} />
      const Page = managementPages[pathname as keyof typeof managementPages]
      let content = Page ? <Page key={currentUrl} /> : (
        <h1 className="font-sans text-[28px] font-bold leading-tight sm:text-[36px]">
          Xin chào, {session.user.fullName}
        </h1>
      )
      if (pathname === ROUTES.COACH.HOME) {
        content = <CoachHomePage coachName={session.user.fullName} onNavigate={navigate} />
      } else if (pathname === ROUTES.COACH.SUPPORT) {
        content = <CoachSupportTicketsPage key={currentUrl} onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (pathname === '/coach/schedule') {
        content = <CoachSchedulePage onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (pathname === ROUTES.COACH.CLASSES) {
        content = <CoachClassesPage coachId={Number(session.user.id)} onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (coachClassId) {
        content = <CoachClassDetailPage key={coachClassId} classId={Number(coachClassId)}
          coachId={Number(session.user.id)} onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (pathname === ROUTES.RECEPTION.HOME) {
        content = <ReceptionHomePage staffName={session.user.fullName} onNavigate={navigate} />
      } else if (pathname === ROUTES.MANAGER.MEMBERS) {
        content = <MembersManagementPage />
      } else if (pathname === ROUTES.RECEPTION.COUNTER) {
        content = <CounterPage key={routeState.register === '1' ? 'register' : lookupVisit} initialSearch={routeState.initialSearch} onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (pathname === ROUTES.RECEPTION.ORDERS && routeState.orderId) {
        content = <DeskOrderDetail key={routeState.orderId} id={routeState.orderId}
          onNavigate={navigate} onLoggedOut={handleLoggedOut} />
      } else if (pathname === ROUTES.RECEPTION.ORDERS) {
        content = (
          <ReceptionOrdersReceiptsPage
            initialTab={routeState.tab === 'invoices' ? 'invoices' : 'orders'}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.RECEPTION.NEEDS_ACTION || pathname === ROUTES.MANAGER.NEEDS_ACTION) {
        content = (
          <ReceptionNeedsActionPage
            isReception={pathname === ROUTES.RECEPTION.NEEDS_ACTION}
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
            initialClassId={routeState.classId}
            initialSessionId={routeState.sessionId}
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
      } else if (pathname === ROUTES.MANAGER.CLASS_NEW) {
        content = <CreateClassPage onNavigate={navigate} />
      } else if (classDetailId) {
        content = <ClassManageDetailPage key={classDetailId} classId={Number(classDetailId)} onNavigate={navigate} />
      } else if (pathname === ROUTES.MANAGER.CLASSES) {
        content = <ClassesManagePage onNavigate={navigate} />
      } else if (pathname === ROUTES.MANAGER.REVIEWS) {
        content = <ManagerReviewsPage />
      } else if (pathname === ROUTES.MANAGER.HOME) {
        content = (
          <ManagerDashboardPage
            showOccupancy={routeState.view === 'class-occupancy'}
            membershipView={routeState.view === 'active-memberships' || routeState.view === 'purchased-memberships'
              ? routeState.view : undefined}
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
            key={`${initialTab}-${routeState.range ?? ''}`}
            initialRange={routeState.range}
            initialTab={initialTab}
            onNavigate={navigate}
            onLoggedOut={handleLoggedOut}
          />
        )
      } else if (pathname === ROUTES.RECEPTION.REPORTS || pathname === ROUTES.COACH.REPORTS) {
        const tabParam = routeState.tab
        const initialTab: ReportTabType =
          tabParam === 'classes' || tabParam === 'revenue' || tabParam === 'attendance'
            ? tabParam
            : pathname === ROUTES.COACH.REPORTS ? 'classes' : 'revenue'
        const StaffReportsPage = pathname === ROUTES.COACH.REPORTS ? CoachReportsPage : ReceptionReportsPage
        content = (
          <StaffReportsPage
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
      return (
        <LoginPage
          returnTo={routeState.returnTo}
          onNavigate={navigate}
          onResumeSession={resumeExpiredSession}
        />
      )

    case ROUTES.SHARED.NOT_FOUND:
    default:
      return <ErrorPage status={404} onNavigate={navigate} />
  }
  }

  return <Suspense fallback={<RouteLoadingFallback />}>{renderRoute()}</Suspense>
}
