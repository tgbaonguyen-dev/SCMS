import { ROUTES } from '@/config/routes'
import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/http/httpClient'

export type StaffRole = Exclude<UserRole, typeof USER_ROLE.Member>

interface PortalAccess {
  role: StaffRole
  /** Other roles that may open the URL directly. They get no menu entry for it. */
  directAccess?: readonly StaffRole[]
  /** Required permission code, or any-of list of permission codes (OR logic). */
  permission?: string | readonly string[]
  /**
   * Permission codes that must ALL be held on top of `permission` (AND logic). Use it when the page cannot work without
   * a second endpoint that has its own permission, so the route, the menu and the shortcuts agree with the API.
   * It applies to the route's own role only: roles that open the URL directly (Manager) are not limited by dynamic permissions.
   */
  alsoRequires?: readonly string[]
}

export interface InternalRoute extends PortalAccess {
  path: string
  label: string
  group: string
  /** Keep the route accessible via deep link/navigation without showing a separate sidebar menu item. */
  hideInSidebar?: boolean
}

// Only routes implemented on this branch appear in the menu. Add a route and its
// access rule together when its owning feature is integrated.
export const internalRoutes: readonly InternalRoute[] = [
  { path: ROUTES.MANAGER.HOME, role: USER_ROLE.Manager, label: 'Tổng Quan', group: 'Tổng Quan' },
  { path: ROUTES.MANAGER.MEMBERS, role: USER_ROLE.Manager, label: 'Thành Viên', group: 'Quản Trị' },
  { path: ROUTES.MANAGER.STAFF, role: USER_ROLE.Manager, label: 'Nhân Sự', group: 'Quản Trị' },
  { path: ROUTES.MANAGER.PERMISSIONS, role: USER_ROLE.Manager, label: 'Phân Quyền', group: 'Quản Trị' },
  { path: ROUTES.MANAGER.MEMBERSHIP_PLANS, role: USER_ROLE.Manager, label: 'Gói Thành Viên', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.SPORTS, role: USER_ROLE.Manager, label: 'Môn Học', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.ROOMS, role: USER_ROLE.Manager, label: 'Phòng Tập', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.EQUIPMENT, role: USER_ROLE.Manager, label: 'Thiết Bị', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.COURSES, role: USER_ROLE.Manager, label: 'Khóa Học', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.ROOM_CLOSURES, role: USER_ROLE.Manager, label: 'Khóa Phòng', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.HOLIDAY_CLOSURES, role: USER_ROLE.Manager, label: 'Ngày Nghỉ Lễ', group: 'Danh Mục' },
  { path: ROUTES.MANAGER.CLASSES, role: USER_ROLE.Manager, label: 'Lớp Học', group: 'Đào Tạo' },
  { path: ROUTES.MANAGER.SCHEDULE, role: USER_ROLE.Manager, permission: 'schedule.view_all',
    label: 'Lịch Trung Tâm', group: 'Đào Tạo' },
  { path: ROUTES.MANAGER.REVIEWS, role: USER_ROLE.Manager, label: 'Đánh Giá Lớp/HLV', group: 'Đào Tạo' },
  { path: ROUTES.MANAGER.REPORTS, role: USER_ROLE.Manager, label: 'Báo Cáo', group: 'Tài Chính' },
  { path: ROUTES.MANAGER.TRANSACTIONS, role: USER_ROLE.Manager, label: 'Lịch Sử Giao Dịch & Hoàn Tiền', group: 'Tài Chính' },
  { path: ROUTES.MANAGER.NEEDS_ACTION, role: USER_ROLE.Manager, label: 'Đối Soát', group: 'Tài Chính' },
  { path: ROUTES.MANAGER.SUPPORT, role: USER_ROLE.Manager, label: 'Phiếu Hỗ Trợ', group: 'Hệ Thống' },
  { path: ROUTES.MANAGER.AUDIT_LOGS, role: USER_ROLE.Manager, label: 'Nhật Ký Thao Tác', group: 'Hệ Thống' },
  { path: ROUTES.MANAGER.SETTINGS, role: USER_ROLE.Manager, label: 'Cấu Hình Hệ Thống', group: 'Hệ Thống' },
  { path: ROUTES.COACH.HOME, role: USER_ROLE.Coach, label: 'Tổng Quan', group: 'Tổng Quan' },
  { path: '/coach/schedule', role: USER_ROLE.Coach, label: 'Lịch Dạy', group: 'Huấn Luyện' },
  { path: ROUTES.COACH.CLASSES, role: USER_ROLE.Coach, label: 'Lớp Phụ Trách', group: 'Huấn Luyện' },
  { path: ROUTES.COACH.SESSIONS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: 'attendance.own', label: 'Điểm Danh & Kết Quả', group: 'Huấn Luyện', hideInSidebar: true },
  { path: ROUTES.COACH.PLANS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: 'plan.manage', label: 'Kế Hoạch Tập', group: 'Huấn Luyện' },
  { path: ROUTES.COACH.MEMBER_PROFILE, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: ['progress.note', 'health.view', 'health.record', 'injury.view', 'message.send'],
    label: 'Hồ Sơ Học Viên', group: 'Huấn Luyện' },
  { path: ROUTES.COACH.AI_RECOMMENDATIONS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: 'ai.recommend', label: 'Gợi Ý Bài Tập AI', group: 'Huấn Luyện' },
  { path: ROUTES.COACH.REPORTS, role: USER_ROLE.Coach, permission: 'report.class',
    label: 'Báo Cáo Lớp', group: 'Huấn Luyện' },
  { path: ROUTES.RECEPTION.HOME, role: USER_ROLE.Receptionist, permission: 'member.view', label: 'Quầy Lễ Tân', group: 'Vận Hành' },
  { path: ROUTES.RECEPTION.COUNTER, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: ['member.view', 'member.register'], label: 'Đăng Ký Học Viên Mới', group: 'Vận Hành' },
  { path: ROUTES.RECEPTION.ATTENDANCE, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'attendance.on_behalf',
    // The workspace finds the class and its roster through the class detail API, which needs class.roster_all.
    alsoRequires: ['class.roster_all'],
    label: 'Điểm Danh Hộ', group: 'Vận Hành' },
  { path: ROUTES.RECEPTION.SUPPORT, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'ticket.handle', label: 'Phiếu Hỗ Trợ', group: 'Vận Hành' },
  { path: ROUTES.RECEPTION.ORDERS, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: ['payment.cash', 'payment.qr', 'payment.resolve', 'refund.record', 'membership.sell', 'receipt.print'],
    label: 'Đơn & Biên Nhận', group: 'Thanh Toán' },
  { path: ROUTES.RECEPTION.NEEDS_ACTION, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: ['payment.resolve', 'refund.record'], label: 'Đối Soát', group: 'Thanh Toán' },
  { path: ROUTES.RECEPTION.CASH_SUMMARY, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'report.cash_own', label: 'Chốt Quỹ Ngày', group: 'Thanh Toán' },
  // Staff reports: report.revenue unlocks Doanh thu, report.class unlocks Lớp học + Điểm danh.
  // The Manager has its own route (/manager/reports) and is not a direct-access role here.
  { path: ROUTES.RECEPTION.REPORTS, role: USER_ROLE.Receptionist,
    permission: ['report.revenue', 'report.class'], label: 'Báo Cáo', group: 'Thanh Toán' },
]

/** Default permissions used only when running with VITE_USE_MOCK_AUTH=true. */
export const DEFAULT_MOCK_PERMISSIONS_BY_ROLE: Partial<Record<UserRole, readonly string[]>> = {
  [USER_ROLE.Manager]: [
    'member.view', 'member.register', 'member.edit', 'member.lock', 'member.change_email',
    'checkin.create', 'membership.sell', 'membership.adjust', 'enrollment.create', 'enrollment.cancel',
    'schedule.view_all', 'class.roster_all', 'payment.cash', 'payment.qr', 'receipt.print',
    'receipt.void', 'payment.resolve', 'refund.record', 'attendance.own', 'attendance.on_behalf',
    'plan.manage', 'progress.note', 'injury.view', 'health.view', 'health.record',
    'message.send', 'message.email', 'ai.recommend', 'review.view_own',
    'ticket.facility', 'ticket.handle', 'report.cash_own', 'report.revenue', 'report.class',
  ],
  // schedule.view_all is Receptionist-only (SRS 02f, migration 005): a Coach always sees their own sessions.
  [USER_ROLE.Coach]: [
    'attendance.own', 'plan.manage', 'progress.note', 'injury.view',
    'health.view', 'health.record', 'message.send', 'message.email', 'ai.recommend',
    'review.view_own', 'ticket.facility',
  ],
  [USER_ROLE.Receptionist]: [
    'member.view', 'member.register', 'member.change_email', 'checkin.create', 'membership.sell',
    'enrollment.create', 'enrollment.cancel', 'schedule.view_all', 'class.roster_all',
    'payment.cash', 'payment.qr', 'receipt.print', 'payment.resolve', 'attendance.on_behalf',
    'ticket.facility', 'ticket.handle', 'report.cash_own',
  ],
}

export function hasPermissionCode(permissions: unknown, code: string): boolean {
  return (
    Array.isArray(permissions) &&
    permissions.every((entry) => typeof entry === 'string') &&
    permissions.includes(code)
  )
}

export function hasAnyPermissionCode(
  permissions: unknown,
  required: string | readonly string[],
): boolean {
  if (typeof required === 'string') {
    return hasPermissionCode(permissions, required)
  }
  return required.some((code) => hasPermissionCode(permissions, code))
}

/** The portal a role sees this route in, or undefined when the role may not open it. */
export function portalRoleFor(access: PortalAccess, role: UserRole): StaffRole | undefined {
  return [access.role, ...access.directAccess ?? []].find((allowed) => allowed === role)
}

export function canAccessPortalRoute(
  access: PortalAccess,
  role: UserRole,
  permissions: unknown,
): boolean {
  if (!portalRoleFor(access, role)) return false
  if (role === access.role && access.alsoRequires?.some((code) => !hasAnyPermissionCode(permissions, code))) return false
  if (!access.permission) return true
  return hasAnyPermissionCode(permissions, access.permission)
}

/** Server authorization denial. Other 403 codes keep their own recovery flow. */
export function isAccessDenied(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN'
}

export const ACCESS_DENIED_EVENT = 'scms:access-denied'

/**
 * Reports a 403 FORBIDDEN page-read error to PageErrorBoundary (X02).
 * Returns true if the error was an authorization denial and handled.
 */
export function reportAccessDenied(error: unknown): boolean {
  if (!isAccessDenied(error)) return false
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACCESS_DENIED_EVENT, { detail: error }))
  }
  return true
}
