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
}

export interface InternalRoute extends PortalAccess {
  path: string
  label: string
  group: string
}

// Only routes implemented on this branch appear in the menu. Add a route and its
// access rule together when its owning feature is integrated.
export const internalRoutes: readonly InternalRoute[] = [
  { path: ROUTES.MANAGER.HOME, role: USER_ROLE.Manager, label: 'Tổng quan', group: 'Tổng quan' },
  { path: ROUTES.MANAGER.MEMBERS, role: USER_ROLE.Manager, label: 'Thành viên', group: 'Quản trị' },
  { path: ROUTES.MANAGER.STAFF, role: USER_ROLE.Manager, label: 'Nhân sự', group: 'Quản trị' },
  { path: ROUTES.MANAGER.PERMISSIONS, role: USER_ROLE.Manager, label: 'Phân quyền', group: 'Quản trị' },
  { path: ROUTES.MANAGER.MEMBERSHIP_PLANS, role: USER_ROLE.Manager, label: 'Gói thành viên', group: 'Danh mục' },
  { path: ROUTES.MANAGER.SPORTS, role: USER_ROLE.Manager, label: 'Môn học', group: 'Danh mục' },
  { path: ROUTES.MANAGER.ROOMS, role: USER_ROLE.Manager, label: 'Phòng tập', group: 'Danh mục' },
  { path: ROUTES.MANAGER.EQUIPMENT, role: USER_ROLE.Manager, label: 'Thiết bị', group: 'Danh mục' },
  { path: ROUTES.MANAGER.COURSES, role: USER_ROLE.Manager, label: 'Khóa học', group: 'Danh mục' },
  { path: ROUTES.MANAGER.ROOM_CLOSURES, role: USER_ROLE.Manager, label: 'Chặn phòng', group: 'Danh mục' },
  { path: ROUTES.MANAGER.HOLIDAY_CLOSURES, role: USER_ROLE.Manager, label: 'Ngày nghỉ lễ', group: 'Danh mục' },
  { path: ROUTES.MANAGER.CLASSES, role: USER_ROLE.Manager, label: 'Lớp học', group: 'Đào tạo' },
  { path: ROUTES.MANAGER.SCHEDULE, role: USER_ROLE.Manager, permission: 'schedule.view_all',
    label: 'Lịch trung tâm', group: 'Đào tạo' },
  { path: ROUTES.MANAGER.REVIEWS, role: USER_ROLE.Manager, label: 'Đánh giá lớp/HLV', group: 'Đào tạo' },
  { path: ROUTES.MANAGER.REPORTS, role: USER_ROLE.Manager, label: 'Báo cáo', group: 'Báo cáo' },
  { path: ROUTES.MANAGER.TRANSACTIONS, role: USER_ROLE.Manager, label: 'Lịch sử giao dịch', group: 'Thanh toán' },
  { path: ROUTES.MANAGER.AUDIT_LOGS, role: USER_ROLE.Manager, label: 'Nhật ký thao tác', group: 'Hệ thống' },
  { path: ROUTES.MANAGER.SETTINGS, role: USER_ROLE.Manager, label: 'Cấu hình hệ thống', group: 'Hệ thống' },
  { path: ROUTES.COACH.HOME, role: USER_ROLE.Coach, label: 'Lịch dạy', group: 'Huấn luyện' },
  { path: ROUTES.COACH.CLASSES, role: USER_ROLE.Coach, label: 'Lớp của tôi', group: 'Huấn luyện' },
  { path: ROUTES.COACH.SESSIONS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: 'attendance.own', label: 'Điểm danh & Kết quả', group: 'Huấn luyện' },
  { path: ROUTES.COACH.PLANS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: 'plan.manage', label: 'Kế hoạch tập', group: 'Huấn luyện' },
  { path: ROUTES.COACH.MEMBER_PROFILE, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: ['progress.note', 'health.view', 'health.record', 'injury.view', 'message.send'],
    label: 'Hồ sơ học viên', group: 'Huấn luyện' },
  { path: ROUTES.COACH.AI_RECOMMENDATIONS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    permission: 'ai.recommend', label: 'Gợi ý bài tập AI', group: 'Huấn luyện' },
  { path: ROUTES.COACH.PROFILE, role: USER_ROLE.Coach,
    label: 'Hồ sơ Huấn luyện viên', group: 'Huấn luyện' },
  { path: ROUTES.RECEPTION.HOME, role: USER_ROLE.Receptionist, permission: 'member.view', label: 'Quầy lễ tân', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.COUNTER, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: ['member.view', 'member.register'], label: 'Phục vụ tại quầy', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.ATTENDANCE, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'attendance.on_behalf', label: 'Điểm danh hộ', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.SUPPORT, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'ticket.handle', label: 'Phiếu hỗ trợ', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.ORDERS, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: ['payment.cash', 'payment.qr', 'payment.resolve', 'membership.sell', 'receipt.print'], label: 'Đơn & Biên nhận', group: 'Thanh toán' },
  { path: ROUTES.RECEPTION.NEEDS_ACTION, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: ['payment.resolve', 'refund.record'], label: 'Cần xử lý', group: 'Thanh toán' },
  { path: ROUTES.RECEPTION.CASH_SUMMARY, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'report.cash_own', label: 'Chốt quỹ ngày', group: 'Thanh toán' },
]

/** Default permissions used only when running with VITE_USE_MOCK_AUTH=true. */
export const DEFAULT_MOCK_PERMISSIONS_BY_ROLE: Partial<Record<UserRole, readonly string[]>> = {
  [USER_ROLE.Manager]: [
    'member.view', 'member.register', 'member.edit', 'member.lock', 'member.change_email',
    'checkin.create', 'membership.sell', 'membership.adjust', 'enrollment.create', 'enrollment.cancel',
    'schedule.view_all', 'class.roster_all', 'payment.cash', 'payment.qr', 'receipt.print',
    'receipt.void', 'payment.resolve', 'refund.record', 'attendance.own', 'attendance.on_behalf',
    'plan.manage', 'progress.note', 'injury.view', 'health.view', 'health.record',
    'message.send', 'message.email', 'ai.recommend', 'review.view_own', 'coach_profile.edit_own',
    'ticket.facility', 'ticket.handle', 'report.cash_own', 'report.revenue', 'report.class',
  ],
  [USER_ROLE.Coach]: [
    'schedule.view_all', 'attendance.own', 'plan.manage', 'progress.note', 'injury.view',
    'health.view', 'health.record', 'message.send', 'message.email', 'ai.recommend',
    'review.view_own', 'coach_profile.edit_own', 'ticket.facility',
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
