/**
 * Single source of the center policy wording shown on the public site and in the member and staff portals.
 *
 * Contract notes (verified against the backend, not assumed):
 * - The refund cutoff is the system setting `policy.member_cancel_refund_hours` (default 24, range 0-168). Only the
 *   Manager can read it (`GET /api/system-settings`); no public or member endpoint exposes it. Screens therefore pass the
 *   live value only when the signed-in Manager's read succeeded, and otherwise describe it as "configured by the center,
 *   default 24 hours" without claiming that 24 hours is the live value.
 * - The order expiry (`payment.order_expiry_minutes`, default 15) is exposed per order through `expiresAt`; screens use
 *   that value and never hard-code a number of minutes.
 * - The membership purchase cap (`membership.max_remaining_days`, default 180) is exposed by the membership preview
 *   (`maxRemainingDays`); static copy says "default 180 days" and never the live value.
 * - The AI context is anonymized: it carries no name, email, phone, original date of birth, PAR-Q+ answers or vitals.
 *   It does carry the latest body metrics (weight, height, BMI, body fat, skeletal muscle, waist) of an AI-consenting
 *   member, so the copy must not claim that body measurements are withheld.
 */

export const REFUND_CUTOFF_SETTING_KEY = 'policy.member_cancel_refund_hours'
export const REFUND_CUTOFF_DEFAULT_HOURS = 24
export const REFUND_CUTOFF_MAX_HOURS = 168

/** Parses the setting value; anything outside the configurable range 0-168 is treated as unknown. */
export function parseRefundCutoffHours(value: string | null | undefined): number | undefined {
  if (value === null || value === undefined) return undefined
  const text = value.trim()
  if (!/^\d+$/.test(text)) return undefined
  const hours = Number(text)
  return hours <= REFUND_CUTOFF_MAX_HOURS ? hours : undefined
}

/** How the cutoff is phrased. `hours` is the live setting when it is known, otherwise undefined. */
export function describeRefundCutoff(hours?: number): string {
  if (hours === undefined) {
    return `đủ sớm trước buổi học đầu tiên (theo thời hạn trung tâm cấu hình, mặc định ${REFUND_CUTOFF_DEFAULT_HOURS} giờ)`
  }
  if (hours === 0) return 'trước khi buổi học đầu tiên bắt đầu'
  return `ít nhất ${hours} giờ trước buổi học đầu tiên (theo cấu hình hiện hành của trung tâm)`
}

/**
 * Member self-cancellation policy, aligned with what POST /api/enrollments/{id}/cancel really does:
 * unpaid -> CANCELLED at any time; paid and early enough -> AWAITING_REFUND (staff refund 100% by hand outside the system);
 * paid but later than the cutoff, or free class -> CANCELLED without refund; first session started -> rejected.
 */
export function cancelRefundPolicyLines(cutoffHours?: number): readonly string[] {
  const lines = [
    `Đăng ký đã thanh toán, hủy ${describeRefundCutoff(cutoffHours)}: chuyển sang Chờ hoàn tiền, nhân viên hoàn 100% thủ công bằng chuyển khoản ngoài hệ thống.`,
  ]
  if (cutoffHours !== 0) {
    lines.push(
      cutoffHours === undefined
        ? 'Hủy sát giờ hơn thời hạn đó: đăng ký được hủy, chỗ được trả lại và không hoàn tiền.'
        : `Hủy sát giờ hơn mức ${cutoffHours} giờ đó: đăng ký được hủy, chỗ được trả lại và không hoàn tiền.`,
    )
  }
  lines.push(
    'Lớp miễn phí (0 ₫): hủy được trước khi lớp khai giảng và không phát sinh hoàn tiền.',
    'Khi đơn đăng ký lớp chưa được thanh toán và hết hạn, chỗ giữ tạm được trả lại.',
    'Sau khi buổi học đầu tiên bắt đầu, học viên không thể tự hủy đăng ký đã được xác nhận.',
  )
  return lines
}

/** Short form used under the register button of a class and in the enrollment confirmation. */
export function cancelRefundSummary(cutoffHours?: number): string {
  const late = cutoffHours === 0 ? '' : 'hủy sát giờ hơn hoặc '
  return `Đăng ký đã thanh toán, hủy ${describeRefundCutoff(cutoffHours)} được hoàn 100% thủ công; ${late}lớp 0 ₫ không hoàn tiền; lớp đã khai giảng không tự hủy được.`
}

/** Sent to the AI service for a member who consented. Mirrors the anonymization the backend really applies. */
export const AI_ANONYMIZATION_NOTE =
  'Khi bạn đồng ý, dịch vụ AI nhận ngữ cảnh tập luyện đã qua xử lý ẩn danh. Gợi ý cá nhân có thể dùng chỉ số cơ thể gần nhất (cân nặng, chiều cao, BMI, % mỡ, khối lượng cơ xương, vòng eo). Hệ thống không gửi họ tên, email, số điện thoại, ngày sinh gốc, khai báo sức khỏe PAR-Q+ hoặc sinh hiệu (nhịp tim, huyết áp) từ hồ sơ. Vui lòng tránh nhập thông tin riêng tư trong mục tiêu và ghi chú tập luyện.'

export const MEDICAL_DISCLAIMER =
  'Các chỉ số và khai báo sức khỏe chỉ mang tính tham khảo cho việc tập luyện thể chất, không phải chẩn đoán hay tư vấn y tế. Nếu có dấu hiệu bất thường, hãy hỏi ý kiến bác sĩ trước khi tập.'

export const HEALTH_PRIVACY_SCOPE =
  'Bạn, huấn luyện viên phụ trách, huấn luyện viên dạy thay trong ngày dạy và Quản lý được xem theo quyền; Lễ tân không được xem. Khai báo sức khỏe PAR-Q+ và sinh hiệu không gửi cho AI. Nếu bạn đồng ý, một số chỉ số cơ thể gần nhất được dùng dưới dạng ẩn danh để gợi ý bài tập cá nhân.'

export const CLASS_REVIEW_NOTES = [
  'Mỗi học viên đánh giá một lần cho mỗi lớp. Đánh giá đã gửi không sửa được.',
  'Huấn luyện viên chỉ thấy nhận xét ẩn danh khi lớp có đủ số lượt đánh giá tối thiểu do trung tâm cấu hình (mặc định 3 lượt); dưới ngưỡng này cả điểm trung bình lẫn nhận xét đều được ẩn.',
] as const

/** Payment copy shared by the QR page, the membership confirmation and the policy modal. */
export const LATE_OR_WRONG_TRANSFER_NOTE =
  'Nếu chuyển đúng số tiền sau khi đơn hết hạn, đơn gói thành viên sẽ tự hoàn tất và hệ thống tính lại thời hạn gói. Đơn lớp chỉ tự hoàn tất khi lớp còn mở đăng ký, còn buổi học, còn chỗ và bạn không bị trùng lịch hoặc trùng môn. Đơn đã hủy, sai số tiền hoặc không còn đủ điều kiện sẽ được đưa vào mục Cần xử lý. Hãy giữ biên lai và liên hệ quầy lễ tân để xác nhận phương án xử lý.'

export const MEMBERSHIP_CAP_NOTE =
  'Khi mua thêm gói còn hạn, gói mới nối tiếp ngay sau gói hiện tại. Tổng số ngày còn lại (kể cả gói nối tiếp) không được vượt mức trần trung tâm cấu hình, mặc định 180 ngày. Cộng bù ngày do trung tâm thực hiện không bị giới hạn này.'

export const MEMBERSHIP_NO_REFUND_NOTE =
  'Gói thành viên không hoàn tiền sau khi thanh toán và không tự động gia hạn.'

export interface PolicySection {
  id: string
  title: string
  items: readonly string[]
}

/** The five areas of the center policy dialog. */
export function centerPolicySections(cutoffHours?: number): readonly PolicySection[] {
  return [
    {
      id: 'account',
      title: '1. Tài khoản và độ tuổi',
      items: [
        'Tài khoản học viên đăng ký bằng Email và được xác minh bằng mã OTP gửi qua Email. Không chia sẻ mật khẩu hoặc mã OTP cho người khác.',
        'Học viên dưới 16 tuổi bắt buộc có người liên hệ khẩn cấp (họ tên và số điện thoại) trước khi đăng ký lớp hoặc mua gói.',
      ],
    },
    {
      id: 'membership',
      title: '2. Gói thành viên',
      items: [MEMBERSHIP_NO_REFUND_NOTE, MEMBERSHIP_CAP_NOTE],
    },
    {
      id: 'enrollment',
      title: '3. Đăng ký, hủy và chuyển lớp',
      items: [
        ...cancelRefundPolicyLines(cutoffHours),
        'Khi trung tâm hủy lớp, học viên đã thanh toán được chọn hoàn tiền 100% hoặc chuyển sang lớp khác trong thời hạn chọn do trung tâm cấu hình (mặc định 7 ngày). Lớp mới giá bằng hoặc thấp hơn: chuyển miễn phí; giá cao hơn: trả thêm phần chênh lệch.',
        'Buổi vắng mặt không được học bù.',
      ],
    },
    {
      id: 'payment',
      title: '4. Thanh toán VietQR và chuyển khoản trễ hoặc sai tiền',
      items: [
        'Đơn thanh toán giữ chỗ đến thời điểm hết hạn hiển thị trên đơn (đồng hồ đếm ngược). Mã QR không làm mới; hết hạn thì phải tạo đơn mới và không chuyển khoản vào mã cũ.',
        'Nhập đúng số tiền và giữ nguyên nội dung chuyển khoản để hệ thống tự xác nhận.',
        LATE_OR_WRONG_TRANSFER_NOTE,
        'Có thể hủy đơn gói thành viên đang chờ thanh toán và còn hạn. Nếu không thanh toán, đơn sẽ tự hết hạn. Nếu bạn đã chuyển khoản, hãy kiểm tra trạng thái đơn trước khi thao tác.',
      ],
    },
    {
      id: 'privacy',
      title: '5. Quyền riêng tư sức khỏe, miễn trừ y tế và AI ẩn danh',
      items: [
        'Khai báo sức khỏe PAR-Q+ không bắt buộc. ' + HEALTH_PRIVACY_SCOPE,
        MEDICAL_DISCLAIMER,
        'Gợi ý bài tập bằng AI chỉ dùng dữ liệu của học viên đã đồng ý và có thể đổi lựa chọn này trong hồ sơ. ' + AI_ANONYMIZATION_NOTE,
      ],
    },
  ]
}
