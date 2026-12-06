/**
 * Shared Vietnamese display labels for backend enum codes so raw English enum values
 * never leak into end-user UI.
 */

export function formatGenderVn(raw?: string | null): string {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'MALE':
    case 'NAM':
      return 'Nam'
    case 'FEMALE':
    case 'NỮ':
      return 'Nữ'
    case 'OTHER':
    case 'KHÁC':
      return 'Khác'
    default:
      return raw ? raw : '—'
  }
}

export function formatSessionStatusVn(raw?: string | null): string {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'SCHEDULED':
      return 'Sắp diễn ra'
    case 'IN_PROGRESS':
    case 'ONGOING':
      return 'Đang diễn ra'
    case 'COMPLETED':
    case 'FINISHED':
      return 'Hoàn thành'
    case 'CANCELLED':
      return 'Đã hủy'
    default:
      return raw ? raw : '—'
  }
}

export function formatClassStatusVn(raw?: string | null): string {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'DRAFT':
      return 'Nháp'
    case 'OPEN':
      return 'Đang mở đăng ký'
    case 'IN_PROGRESS':
    case 'ONGOING':
      return 'Đang học'
    case 'FINISHED':
    case 'COMPLETED':
      return 'Đã kết thúc'
    case 'CANCELLED':
      return 'Đã hủy'
    default:
      return raw ? raw : '—'
  }
}

export function formatNotificationEventTypeVn(raw?: string | null): string {
  const code = (raw ?? '').trim().toUpperCase()
  const map: Record<string, string> = {
    ORDER_PAID: 'Thanh toán thành công',
    ORDER_EXPIRED: 'Đơn hết hạn',
    ORDER_NEEDS_RESOLUTION: 'Cần đối soát',
    PAYMENT_SUCCESS: 'Thanh toán thành công',
    PAYMENT_ANOMALY: 'Cần đối soát',
    MEMBERSHIP_EXPIRING: 'Sắp hết hạn gói',
    MEMBERSHIP_EXPIRED: 'Gói hết hạn',
    CLASS_ENROLLED: 'Đăng ký lớp',
    CLASS_CANCELLED: 'Lớp bị hủy',
    CLASS_REMINDER: 'Nhắc lịch học',
    CLASS_FINISHED: 'Hoàn thành lớp',
    SESSION_REMINDER: 'Nhắc buổi học',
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
    SYSTEM: 'Hệ thống',
    GENERAL: 'Thông báo chung',
  }
  return map[code] ?? 'Thông báo'
}
