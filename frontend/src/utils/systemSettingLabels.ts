/**
 * Vietnamese labels of the `system_settings` keys (docs/db seed + SCMS.Business SettingRules).
 * Shared by the settings screen and the audit log so one key always reads the same.
 * Values and defaults live in the database; this file only names them.
 */
export const SYSTEM_SETTING_LABEL_VN: Readonly<Record<string, string>> = {
  'center.opening_hours': 'Giờ mở cửa trung tâm',
  'auth.otp_expiry_minutes': 'Thời hạn mã OTP',
  'auth.otp_max_attempts': 'Số lần nhập sai OTP tối đa',
  'auth.otp_resend_cooldown_seconds': 'Thời gian chờ gửi lại mã OTP (giây)',
  'auth.login_max_failed_attempts': 'Số lần sai mật khẩu tối đa',
  'auth.login_lockout_minutes': 'Thời gian tạm khóa đăng nhập (phút)',
  'membership.max_remaining_days': 'Thời hạn gói cộng dồn tối đa',
  'membership.expiry_reminder_days': 'Nhắc gói sắp hết hạn trước (ngày)',
  'payment.order_expiry_minutes': 'Thời hạn đơn chờ thanh toán',
  'payment.reconcile_interval_minutes': 'Chu kỳ đối soát thanh toán (phút)',
  'class.almost_full_threshold_pct': 'Ngưỡng nhãn Sắp đầy (%)',
  'class.session_reminder_hours': 'Nhắc buổi học sắp tới trước (giờ)',
  'class.low_enrollment_alert_hours': 'Cảnh báo thiếu sĩ số trước buổi đầu (giờ)',
  'class.cancel_choice_deadline_days': 'Hạn chọn phương án khi trung tâm hủy lớp (ngày)',
  'policy.cancel_class_min_hours': 'Hủy cả lớp tối thiểu trước buổi đầu (giờ)',
  'policy.modify_session_min_hours': 'Hủy, đổi giờ hoặc đổi phòng một buổi trước (giờ)',
  'policy.member_cancel_refund_hours': 'Hạn hoàn tiền khi hủy lớp (giờ)',
  'training.attendance_cutoff_time': 'Giờ chốt điểm danh trong ngày học',
  'training.review_window_days': 'Thời gian mở đánh giá sau khi lớp kết thúc (ngày)',
  'training.coach_rating_min_reviews': 'Số lượt đánh giá tối thiểu để hiện điểm HLV',
  'ai.enabled': 'Bật gợi ý bài tập bằng AI',
  'ai.daily_limit_per_coach': 'Giới hạn gợi ý AI/ngày',
  'ai.daily_limit_global': 'Giới hạn gợi ý AI toàn trung tâm/ngày',
}

/** Label of a setting key; falls back to `fallback` (for example the server description) and then to the key. */
export function getSystemSettingLabel(key: string, fallback?: string): string {
  return SYSTEM_SETTING_LABEL_VN[key] ?? (fallback || key)
}
