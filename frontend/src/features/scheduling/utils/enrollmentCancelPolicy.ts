import { ENROLLMENT_STATUS_META, getEnumMeta, type EnumBadgeTone } from '@/utils/enumLabels'

import { formatDateTimeVn } from '@/utils/date'

export const PAID_CLASS_REFUND_POLICY =
  'Bạn được hoàn 100% học phí nếu hủy đủ sớm theo thời hạn báo trước của trung tâm. Hủy sát giờ hơn mốc này sẽ không được hoàn tiền.'

export function paidClassRefundPolicy(deadline: string | null | undefined): string {
  if (!deadline) return PAID_CLASS_REFUND_POLICY
  return `Hạn hủy để được hoàn 100% học phí là ${formatDateTimeVn(deadline)} (giờ Việt Nam). Sau mốc này, tự hủy sẽ không được hoàn tiền.`
}

export function cancelRefundPolicy(deadline: string | null | undefined): string {
  const payment = deadline
    ? `${paidClassRefundPolicy(deadline)} Đăng ký đủ điều kiện chuyển sang Chờ hoàn tiền.`
    : 'Lớp miễn phí hoặc đăng ký chưa thanh toán không phát sinh hoàn tiền.'
  return `${payment} Sau khi lớp khai giảng, bạn không thể tự hủy đăng ký.`
}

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
