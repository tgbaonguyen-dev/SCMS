import { cancelRefundPolicyLines } from '@/features/policy/centerPolicy'
import { ENROLLMENT_STATUS_META, getEnumMeta, type EnumBadgeTone } from '@/utils/enumLabels'

/**
 * Member self-cancellation policy copy.
 *
 * The refund deadline is the system setting `policy.member_cancel_refund_hours` (default 24, range 0-168),
 * which only the Manager can read. The Member portal has no API for the live value, so the screens must not
 * turn 24 hours into a condition: the real outcome is always the status the cancel call returns.
 */
export const CANCEL_REFUND_POLICY_LINES: readonly string[] = cancelRefundPolicyLines()

export interface CancelOutcome {
  status: string
  label: string
  tone: EnumBadgeTone
  title: string
  description: string
}

/** Builds the badge and the success message from the status that POST /api/enrollments/{id}/cancel returned. */
export function describeCancelOutcome(status: string, className: string): CancelOutcome {
  const code = status.trim().toUpperCase()
  const meta = getEnumMeta(ENROLLMENT_STATUS_META, code, 'Đã xử lý')
  if (code === 'AWAITING_REFUND') {
    return {
      status: code,
      label: meta.label,
      tone: meta.tone,
      title: `Đã hủy lớp ${className}, chờ hoàn tiền`,
      description:
        'Bạn hủy trong thời hạn được hoàn tiền nên trung tâm sẽ hoàn 100% học phí. Chỗ học đã được trả lại và các buổi học sắp tới đã gỡ khỏi lịch của bạn.',
    }
  }
  if (code === 'CANCELLED') {
    return {
      status: code,
      label: meta.label,
      tone: meta.tone,
      title: `Đã hủy lớp ${className}`,
      description:
        'Đăng ký được hủy và không phát sinh hoàn tiền (đơn chưa thanh toán, lớp miễn phí hoặc hủy sát giờ khai giảng). Chỗ học đã được trả lại.',
    }
  }
  return {
    status: code,
    label: meta.label,
    tone: meta.tone,
    title: `Đã xử lý yêu cầu hủy lớp ${className}`,
    description: `Trạng thái đăng ký hiện tại: ${meta.label}.`,
  }
}
