/**
 * Canonical Vietnamese display labels and semantic badge tones for all 23 DBML v1.3 enums
 * (aligned 1-1 with docs/design/FRONTEND-UI-STANDARD.md & SCMS.Domain/Enums).
 */

export type EnumBadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'orange' | 'neutral'

export interface EnumMeta {
  label: string
  tone: EnumBadgeTone
}

export function getEnumMeta(
  map: Record<string, EnumMeta>,
  raw?: string | null,
  fallbackLabel = '—',
): EnumMeta {
  const code = (raw ?? '').trim().toUpperCase()
  if (code && map[code]) return map[code]
  return { label: fallbackLabel, tone: 'neutral' }
}

export const ACCOUNT_STATUS_META: Record<string, EnumMeta> = {
  PENDING_ACTIVATION: { label: 'Chưa kích hoạt', tone: 'warning' },
  ACTIVE: { label: 'Hoạt động', tone: 'success' },
  LOCKED: { label: 'Đã khóa', tone: 'danger' },
}

export const GENDER_META: Record<string, EnumMeta> = {
  MALE: { label: 'Nam', tone: 'neutral' },
  FEMALE: { label: 'Nữ', tone: 'neutral' },
  OTHER: { label: 'Khác', tone: 'neutral' },
}

export const ROLE_CODE_META: Record<string, EnumMeta> = {
  MANAGER: { label: 'Quản lý', tone: 'orange' },
  COACH: { label: 'Huấn luyện viên', tone: 'info' },
  RECEPTIONIST: { label: 'Lễ tân', tone: 'warning' },
  MEMBER: { label: 'Học viên', tone: 'success' },
}

export const COURSE_LEVEL_META: Record<string, EnumMeta> = {
  BASIC: { label: 'Cơ bản', tone: 'info' },
  INTERMEDIATE: { label: 'Trung cấp', tone: 'orange' },
  ADVANCED: { label: 'Nâng cao', tone: 'danger' },
}

export const COURSE_STATUS_META: Record<string, EnumMeta> = {
  ACTIVE: { label: 'Đang mở', tone: 'success' },
  DISCONTINUED: { label: 'Ngừng mở', tone: 'neutral' },
}

export const ACTIVE_STATUS_META: Record<string, EnumMeta> = {
  ACTIVE: { label: 'Hoạt động', tone: 'success' },
  INACTIVE: { label: 'Ngừng hoạt động', tone: 'neutral' },
}

export const CLOSURE_TYPE_META: Record<string, EnumMeta> = {
  MAINTENANCE: { label: 'Bảo trì', tone: 'warning' },
  EVENT: { label: 'Sự kiện', tone: 'info' },
  OTHER: { label: 'Khác', tone: 'neutral' },
}

export const CLOSURE_STATUS_META: Record<string, EnumMeta> = {
  ACTIVE: { label: 'Đang hiệu lực', tone: 'warning' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },
}

export const CLASS_STATUS_META: Record<string, EnumMeta> = {
  DRAFT: { label: 'Nháp', tone: 'neutral' },
  OPEN: { label: 'Mở đăng ký', tone: 'info' },
  ONGOING: { label: 'Đang diễn ra', tone: 'success' },
  FINISHED: { label: 'Đã kết thúc', tone: 'neutral' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
}

export const SESSION_STATUS_META: Record<string, EnumMeta> = {
  DRAFT: { label: 'Nháp', tone: 'neutral' },
  SCHEDULED: { label: 'Đã lên lịch', tone: 'info' },
  COMPLETED: { label: 'Đã hoàn thành', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
}

export const ENROLLMENT_STATUS_META: Record<string, EnumMeta> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', tone: 'warning' },
  ENROLLED: { label: 'Đang theo học', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'neutral' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
  AWAITING_CHOICE: { label: 'Chờ chọn phương án', tone: 'orange' },
  PENDING_DECISION: { label: 'Quá hạn chọn', tone: 'warning' },
  TRANSFERRED: { label: 'Đã chuyển lớp', tone: 'info' },
  AWAITING_REFUND: { label: 'Chờ hoàn tiền', tone: 'warning' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'neutral' },
}

/** Source of a recorded refund (RefundHistoryItemDto.sourceType). */
export const REFUND_SOURCE_META: Record<string, EnumMeta> = {
  ORDER: { label: 'Đơn hàng', tone: 'info' },
  PAYMENT: { label: 'Thanh toán trùng', tone: 'warning' },
  ENROLLMENT: { label: 'Đăng ký lớp', tone: 'orange' },
}

export const MEMBERSHIP_STATUS_META: Record<string, EnumMeta> = {
  PENDING_PAYMENT: { label: 'Chờ thanh toán', tone: 'warning' },
  PENDING_START: { label: 'Đã mua nối tiếp', tone: 'info' },
  ACTIVE: { label: 'Đang sử dụng', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'neutral' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
}

export const ORDER_TYPE_META: Record<string, EnumMeta> = {
  MEMBERSHIP: { label: 'Gói thành viên', tone: 'info' },
  CLASS: { label: 'Đăng ký lớp', tone: 'orange' },
  CLASS_DIFFERENCE: { label: 'Chênh lệch chuyển lớp', tone: 'warning' },
}

export const ORDER_STATUS_META: Record<string, EnumMeta> = {
  PENDING: { label: 'Chờ thanh toán', tone: 'warning' },
  PAID: { label: 'Đã thanh toán', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'neutral' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
  NEEDS_REVIEW: { label: 'Chờ đối soát', tone: 'orange' },
  RESOLVED: { label: 'Đã xử lý', tone: 'info' },
}

export const TRANSACTION_STATUS_META: Record<string, EnumMeta> = {
  ...ORDER_STATUS_META,
  DUPLICATE: { label: 'Giao dịch trùng', tone: 'warning' },
  REFUNDED: ENROLLMENT_STATUS_META.REFUNDED,
}

export const REVIEW_REASON_META: Record<string, EnumMeta> = {
  LATE_NO_SEAT: { label: 'Tiền về trễ, lớp hết chỗ', tone: 'warning' },
  CANCELLED_ORDER: { label: 'Tiền về cho đơn đã hủy', tone: 'warning' },
  AMOUNT_MISMATCH: { label: 'Số tiền không khớp', tone: 'danger' },
}

export const RESOLUTION_META: Record<string, EnumMeta> = {
  ACCEPTED: { label: 'Chấp nhận & hoàn tất', tone: 'success' },
  TRANSFERRED: { label: 'Đã chuyển lớp', tone: 'info' },
  REFUNDED: { label: 'Đã hoàn tiền', tone: 'neutral' },
}

export const PAYMENT_METHOD_META: Record<string, EnumMeta> = {
  VIETQR: { label: 'Chuyển khoản VietQR', tone: 'info' },
  CASH: { label: 'Tiền mặt', tone: 'success' },
}

export const RECEIPT_KIND_META: Record<string, EnumMeta> = {
  ORIGINAL: { label: 'Bản gốc', tone: 'success' },
  VOID: { label: 'Bản hủy', tone: 'danger' },
  ADJUSTMENT: { label: 'Bản điều chỉnh', tone: 'warning' },
}

export const ATTENDANCE_STATUS_META: Record<string, EnumMeta> = {
  PRESENT: { label: 'Có mặt', tone: 'success' },
  LATE: { label: 'Đi trễ', tone: 'warning' },
  ABSENT: { label: 'Vắng mặt', tone: 'danger' },
}

export const MEASUREMENT_METHOD_META: Record<string, EnumMeta> = {
  SCALE: { label: 'Cân thông thường', tone: 'neutral' },
  BODY_COMPOSITION: { label: 'Máy đo thành phần cơ thể', tone: 'info' },
  TAPE: { label: 'Thước dây', tone: 'neutral' },
  OTHER: { label: 'Khác', tone: 'neutral' },
}

export const AI_STATUS_META: Record<string, EnumMeta> = {
  PROCESSING: { label: 'Đang xử lý', tone: 'info' },
  DONE: { label: 'Hoàn tất', tone: 'success' },
  FAILED: { label: 'Thất bại', tone: 'danger' },
}

export const TICKET_CATEGORY_META: Record<string, EnumMeta> = {
  PAYMENT: { label: 'Thanh toán', tone: 'info' },
  CLASS: { label: 'Lớp học', tone: 'orange' },
  ACCOUNT: { label: 'Tài khoản', tone: 'neutral' },
  FACILITY: { label: 'Cơ sở vật chất', tone: 'warning' },
  OTHER: { label: 'Khác', tone: 'neutral' },
}

export const TICKET_STATUS_META: Record<string, EnumMeta> = {
  NEW: { label: 'Mới', tone: 'info' },
  IN_PROGRESS: { label: 'Đang xử lý', tone: 'warning' },
  DONE: { label: 'Đã xong', tone: 'success' },
}

/* --- Convenience formatters --- */

export function formatGenderVn(raw?: string | null): string {
  const code = (raw ?? '').trim().toUpperCase()
  if (code === 'NAM') return 'Nam'
  if (code === 'NỮ') return 'Nữ'
  if (code === 'KHÁC') return 'Khác'
  return getEnumMeta(GENDER_META, raw, raw || '—').label
}

export function formatSessionStatusVn(raw?: string | null): string {
  return getEnumMeta(SESSION_STATUS_META, raw, raw || '—').label
}

export function formatClassStatusVn(raw?: string | null): string {
  return getEnumMeta(CLASS_STATUS_META, raw, raw || '—').label
}

export function formatNotificationEventTypeVn(raw?: string | null): string {
  const code = (raw ?? '').trim().toUpperCase()
  const map: Record<string, string> = {
    ORDER_PAID: 'Thanh toán thành công',
    ORDER_EXPIRED: 'Đơn hết hạn',
    ORDER_NEEDS_REVIEW: ORDER_STATUS_META.NEEDS_REVIEW.label,
    NEEDS_REVIEW: ORDER_STATUS_META.NEEDS_REVIEW.label,
    PAYMENT_SUCCESS: 'Thanh toán thành công',
    PAYMENT_ANOMALY: 'Cần đối soát',
    MEMBERSHIP_EXPIRING: 'Sắp hết hạn gói',
    MEMBERSHIP_EXPIRED: 'Gói hết hạn',
    CLASS_ENROLLED: 'Đăng ký lớp',
    CLASS_CANCELLED: 'Lớp bị hủy',
    CLASS_REMINDER: 'Nhắc lịch học',
    CLASS_FINISHED: 'Hoàn thành lớp',
    SESSION_REMINDER: 'Nhắc buổi học',
    SESSION_ADDED: 'Thêm buổi học',
    SESSION_CANCELLED: 'Buổi học bị hủy',
    SUBSTITUTE_COACH: 'Đổi HLV dạy thay',
    COACH_MESSAGE: 'Tin nhắn từ HLV',
    HOMEWORK_ASSIGNED: 'Bài tập về nhà',
    REVIEW_INVITE: 'Mời đánh giá lớp',
    REVIEW_REMINDER: 'Nhắc đánh giá lớp',
    TICKET_CREATED: 'Phiếu hỗ trợ mới',
    TICKET_REPLIED: 'Phản hồi hỗ trợ',
    TICKET_RESOLVED: 'Phiếu đã hoàn tất',
    REFUND_COMPLETED: 'Hoàn tiền hoàn tất',
    LOW_ENROLLMENT: 'Cảnh báo ít học viên',
    PAYMENT_REVIEW: 'Cần đối soát',
    FREE_CLASS_ENROLLED: 'Đăng ký lớp',
    CLASS_COACH_CHANGED: 'Đổi huấn luyện viên',
    SESSION_RESCHEDULED: 'Đổi lịch buổi học',
    SESSION_SUBSTITUTE_COACH: 'Đổi HLV dạy thay',
    TICKET_UPDATED: 'Cập nhật phiếu hỗ trợ',
    COACH_HOMEWORK: 'Bài tập về nhà',
    PROGRESS_NOTE_CREATED: 'Nhận xét tiến độ',
    TRAINING_PLAN_CREATED: 'Kế hoạch tập luyện mới',
    TRAINING_PLAN_UPDATED: 'Kế hoạch tập luyện cập nhật',
    AI_RECOMMENDATION_DONE: 'Gợi ý AI đã sẵn sàng',
    AI_RECOMMENDATION_FAILED: 'Gợi ý AI thất bại',
    MEMBERSHIP_DAYS_ADJUSTED: 'Điều chỉnh ngày gói',
    SYSTEM: 'Hệ thống',
    GENERAL: 'Thông báo chung',
  }
  return map[code] ?? 'Thông báo'
}

export const EQUIPMENT_GROUPS: Record<string, string> = {
  FITNESS_MACHINE: 'Máy tập',
  WEIGHT: 'Tạ và thanh đòn',
  SPORT_EQUIPMENT: 'Dụng cụ thể thao',
  TRAINING_ACCESSORY: 'Dụng cụ bổ trợ',
  AQUATIC_EQUIPMENT: 'Dụng cụ dưới nước',
  ELECTRONIC: 'Thiết bị điện tử',
  FACILITY: 'Thiết bị tiện ích',
  OTHER: 'Khác',
}
