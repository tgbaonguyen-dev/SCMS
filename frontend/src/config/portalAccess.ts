import { ROUTES } from '@/config/routes'
import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'
import { ApiError } from '@/lib/http/httpClient'

export type StaffRole = Exclude<UserRole, typeof USER_ROLE.Member>

interface PortalAccess {
  role: StaffRole
  /** Other roles that may open the URL directly. They get no menu entry for it. */
  directAccess?: readonly StaffRole[]
  permission?: string
}

export interface InternalRoute extends PortalAccess {
  path: string
  label: string
  group: string
}

// Only routes implemented on this branch appear in the menu. Add a route and its
// access rule together when its owning feature is integrated.
export const internalRoutes: readonly InternalRoute[] = [
  { path: ROUTES.MANAGER.HOME, role: USER_ROLE.Manager, label: 'Tổng quan (G01)', group: 'Tổng quan' },
  { path: ROUTES.MANAGER.MEMBERS, role: USER_ROLE.Manager, label: 'Thành viên', group: 'Quản trị' },
  { path: ROUTES.MANAGER.STAFF, role: USER_ROLE.Manager, label: 'Nhân sự', group: 'Quản trị' },
  { path: ROUTES.MANAGER.PERMISSIONS, role: USER_ROLE.Manager, label: 'Phân quyền', group: 'Quản trị' },
  { path: ROUTES.MANAGER.MEMBERSHIP_PLANS, role: USER_ROLE.Manager, label: 'Gói thành viên (G05)', group: 'Danh mục' },
  { path: ROUTES.MANAGER.SPORTS, role: USER_ROLE.Manager, label: 'Môn học (G06)', group: 'Danh mục' },
  { path: ROUTES.MANAGER.ROOMS, role: USER_ROLE.Manager, label: 'Phòng tập (G07)', group: 'Danh mục' },
  { path: ROUTES.MANAGER.EQUIPMENT, role: USER_ROLE.Manager, label: 'Thiết bị (G08)', group: 'Danh mục' },
  { path: ROUTES.MANAGER.COURSES, role: USER_ROLE.Manager, label: 'Khóa học (G09)', group: 'Danh mục' },
  { path: ROUTES.MANAGER.REVIEWS, role: USER_ROLE.Manager, label: 'Đánh giá lớp/HLV (G18)', group: 'Đào tạo' },
  { path: ROUTES.MANAGER.REPORTS, role: USER_ROLE.Manager, label: 'Báo cáo (G15)', group: 'Báo cáo' },
  { path: ROUTES.MANAGER.TRANSACTIONS, role: USER_ROLE.Manager, label: 'Lịch sử giao dịch', group: 'Thanh toán' },
  { path: ROUTES.MANAGER.AUDIT_LOGS, role: USER_ROLE.Manager, label: 'Nhật ký thao tác (G16)', group: 'Hệ thống' },
  { path: ROUTES.MANAGER.SETTINGS, role: USER_ROLE.Manager, label: 'Cấu hình hệ thống (G17)', group: 'Hệ thống' },
  { path: ROUTES.COACH.HOME, role: USER_ROLE.Coach, label: 'Tổng quan', group: 'Huấn luyện' },
  { path: ROUTES.COACH.SESSIONS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    label: 'Điểm danh & Kết quả (C03)', group: 'Huấn luyện' },
  { path: ROUTES.COACH.PLANS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    label: 'Kế hoạch tập (C04)', group: 'Huấn luyện' },
  { path: ROUTES.COACH.MEMBER_PROFILE, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    label: 'Hồ sơ học viên (C06)', group: 'Huấn luyện' },
  { path: ROUTES.COACH.AI_RECOMMENDATIONS, role: USER_ROLE.Coach, directAccess: [USER_ROLE.Manager],
    label: 'Gợi ý bài tập AI (C05)', group: 'Huấn luyện' },
  { path: ROUTES.COACH.PROFILE, role: USER_ROLE.Coach,
    label: 'Hồ sơ Huấn luyện viên', group: 'Huấn luyện' },
  { path: ROUTES.RECEPTION.HOME, role: USER_ROLE.Receptionist, permission: 'member.view', label: 'Quầy lễ tân', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.COUNTER, role: USER_ROLE.Receptionist, label: 'Phục vụ tại quầy', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.ATTENDANCE, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    label: 'Điểm danh hộ (R09)', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.SUPPORT, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    permission: 'ticket.handle', label: 'Phiếu hỗ trợ (R10)', group: 'Vận hành' },
  { path: ROUTES.RECEPTION.ORDERS, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    label: 'Đơn & Biên nhận (R07)', group: 'Thanh toán' },
  { path: ROUTES.RECEPTION.NEEDS_ACTION, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    label: 'Cần xử lý (R08)', group: 'Thanh toán' },
  { path: ROUTES.RECEPTION.CASH_SUMMARY, role: USER_ROLE.Receptionist, directAccess: [USER_ROLE.Manager],
    label: 'Chốt quỹ ngày (R11)', group: 'Thanh toán' },
]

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
  return Array.isArray(permissions) && permissions.every((code) => typeof code === 'string') &&
    permissions.includes(access.permission)
}

/** Server authorization denial. Other 403 codes keep their own recovery flow. */
export function isAccessDenied(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN'
}
