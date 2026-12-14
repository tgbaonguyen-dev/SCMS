import { addDaysIso, todayIsoVn } from '@/utils/date'
import {
  getPublicMembershipPlansApi,
  previewMembershipCheckoutApi,
  type BackendMembershipPreviewResponse,
} from '../api/membershipApi'

/** UC16: lý do cộng bù dài 5–500 ký tự đã cắt khoảng trắng (SRS); backend `AdjustMembershipDaysRequestValidator` kiểm đúng khoảng này kể từ PR #122. */
export const ADJUST_REASON_MIN = 5
export const ADJUST_REASON_MAX = 500
export const ADJUST_DAYS_MIN = 1
export const ADJUST_DAYS_MAX = 90
/** Trần mặc định khi preview không trả `maxRemainingDays`. */
export const MEMBERSHIP_CAP_DAYS = 180

export interface MembershipChainEnd {
  /** Ngày hết hạn của gói cuối cùng trong chuỗi (ACTIVE hoặc PENDING_START cuối). */
  endDate: string
  /** Trần số ngày còn lại theo cấu hình (preview), dùng cho ghi chú vượt trần. */
  maxRemainingDays: number
}

/**
 * Backend không có API liệt kê chuỗi gói cho lễ tân. Bản xem trước (`POST /api/memberships/preview`)
 * tính ngày bắt đầu gói kế tiếp = ngày hết hạn lớn nhất của các gói ACTIVE/PENDING_START còn hạn + 1,
 * và bằng hôm nay khi học viên không có chuỗi nào. Vì vậy ngày hết hạn của gói cuối chuỗi là
 * `startDate - 1`, không phụ thuộc thứ tự mảng hay gói đầu tiên đang hiệu lực.
 * Trả `null` khi bản xem trước cho thấy không có chuỗi (không suy ra gì).
 */
export function chainEndFromPreview(
  preview: Pick<BackendMembershipPreviewResponse, 'startDate'> & { maxRemainingDays?: number },
  today: string = todayIsoVn(),
): MembershipChainEnd | null {
  const start = preview.startDate.slice(0, 10)
  if (start <= today) return null
  return { endDate: addDaysIso(start, -1), maxRemainingDays: preview.maxRemainingDays ?? MEMBERSHIP_CAP_DAYS }
}

/** Chỉ đọc: dùng bất kỳ gói công khai nào làm đầu vào cho bản xem trước. Ném lỗi khi không xác định được chuỗi. */
export async function loadMembershipChainEnd(
  memberId: number,
  signal: AbortSignal,
): Promise<MembershipChainEnd> {
  const plans = await getPublicMembershipPlansApi(signal)
  const plan = plans[0]
  if (!plan) throw new Error('Chưa có gói thành viên để xác định hạn cuối chuỗi gói.')
  const preview = await previewMembershipCheckoutApi({ memberId, planId: plan.id }, signal)
  const chain = chainEndFromPreview(preview)
  if (!chain) throw new Error('Không xác định được chuỗi gói hiện có của học viên.')
  return chain
}

export function remainingDaysFromToday(isoDate: string, today: string = todayIsoVn()): number {
  const ms = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)
  return Math.round(ms / 86_400_000) + 1
}
