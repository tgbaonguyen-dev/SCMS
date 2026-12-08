import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'

export interface PublicSupportPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

const SUPPORT_TOPICS = [
  {
    tag: 'THANH TOÁN VIETQR',
    title: 'Chuyển khoản quá hạn 15 phút hoặc sai nội dung',
    body: 'Hệ thống tự động đối soát. Nếu lớp còn chỗ, đơn vẫn được hoàn tất; nếu hết chỗ hoặc lệch số tiền, đơn chuyển sang trạng thái "Cần xử lý" để Lễ tân liên hệ hoàn tiền 100% hoặc chuyển lớp.',
  },
  {
    tag: 'LỚP HỌC & LỊCH TẬP',
    title: 'Chính sách hủy đăng ký lớp & lớp bị trung tâm hủy',
    body: 'Học viên tự hủy trước ngày khai giảng sẽ nhả chỗ ngay và không hoàn tiền. Khi trung tâm hủy lớp, học viên được chọn Hoàn tiền 100% hoặc Chuyển sang lớp khác trong 7 ngày.',
  },
  {
    tag: 'TÀI KHOẢN & EMAIL OTP',
    title: 'Kích hoạt tài khoản đăng ký tại quầy hoặc đổi Email',
    body: 'Nếu bạn đăng ký trực tiếp tại quầy lễ tân, chọn "Kích hoạt tài khoản" để nhận mã OTP 6 chữ số qua Email và đặt mật khẩu cá nhân.',
  },
  {
    tag: 'CƠ SỞ VẬT CHẤT',
    title: 'Báo hỏng thiết bị phòng tập',
    body: 'Học viên có thể gửi phiếu hỗ trợ loại "Cơ sở vật chất" kèm tên phòng và thiết bị trong Cổng Học viên để bộ phận kỹ thuật xử lý kịp thời.',
  },
] as const

/**
 * Screen: Hỗ trợ công khai | Figma: 03 · Website Screens (25:123)
 */
export function PublicSupportPage({ onNavigate }: PublicSupportPageProps) {
  const { session, isAuthenticated } = useAuth()
  const role = isAuthenticated && session ? session.user.role : null
  const isSupportQueueStaff =
    role === USER_ROLE.Receptionist || role === USER_ROLE.Manager
  const isCoach = role === USER_ROLE.Coach

  return (
    <PublicLayout activeNav="support" onNavigate={onNavigate}>
      <section className="border-b border-border-divider bg-[#0b0b0b] px-6 py-[56px] lg:px-[80px]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-[14px]">
          <p className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
            Trung tâm hỗ trợ học viên &amp; khách thăm
          </p>
          <h1 className="font-display text-[36px] font-bold leading-[1.2] uppercase sm:text-[44px]">
            HỖ TRỢ &amp; <span className="text-brand-orange">GIẢI ĐÁP NHANH</span>
          </h1>
          <p className="max-w-[760px] font-sans text-[15px] leading-[1.6] text-text-secondary">
            Đội ngũ lễ tân Kinetra trực tiếp tiếp nhận phiếu hỗ trợ trực tuyến và tại quầy xuyên
            suốt giờ mở cửa.
          </p>
        </div>
      </section>

      <section className="px-6 py-[64px] lg:px-[80px]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-start gap-[28px] lg:grid-cols-[1fr_380px]">
          <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2">
            {SUPPORT_TOPICS.map((topic) => (
              <article
                key={topic.title}
                className="flex flex-col gap-[10px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[24px]"
              >
                <span className="font-sans text-[11px] font-semibold tracking-[0.44px] text-brand-orange uppercase">
                  {topic.tag}
                </span>
                <h2 className="font-display text-[19px] font-bold leading-[1.3] text-text-primary">
                  {topic.title}
                </h2>
                <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
                  {topic.body}
                </p>
              </article>
            ))}
          </div>

          <aside className="flex flex-col gap-[16px] rounded-[4px] border border-brand-orange bg-[#0e0e0e] p-[28px]">
            <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
              GỬI PHIẾU HỖ TRỢ TRỰC TUYẾN
            </span>
            <h2 className="font-display text-[22px] font-bold uppercase text-text-primary">
              CẦN LỄ TÂN KIỂM TRA ĐƠN HOẶC LỚP HỌC?
            </h2>
            <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
              {isSupportQueueStaff
                ? 'Bạn đang đăng nhập bằng tài khoản nhân sự vận hành. Mở hàng đợi phiếu hỗ trợ để tra cứu và phản hồi yêu cầu từ học viên.'
                : isCoach
                  ? 'Bạn đang đăng nhập bằng tài khoản Huấn luyện viên. Quay về Cổng Huấn luyện viên để theo dõi lớp dạy và học viên.'
                  : 'Đăng nhập vào Cổng Học viên để gửi phiếu hỗ trợ gắn trực tiếp với tài khoản và theo dõi phản hồi theo thời gian thực.'}
            </p>

            <Button
              type="button"
              variant="primary"
              fullWidth
              onClick={() =>
                onNavigate(
                  isSupportQueueStaff
                    ? ROUTES.RECEPTION.SUPPORT
                    : isCoach
                      ? ROUTES.COACH.HOME
                      : isAuthenticated
                        ? ROUTES.MEMBER.SUPPORT
                        : `${ROUTES.AUTH.LOGIN}?returnTo=${encodeURIComponent(ROUTES.MEMBER.SUPPORT)}`,
                )
              }
            >
              {isSupportQueueStaff
                ? 'MỞ HÀNG ĐỢI PHIẾU HỖ TRỢ'
                : isCoach
                  ? 'VỀ CỔNG HUẤN LUYỆN VIÊN'
                  : isAuthenticated
                    ? 'MỞ PHIẾU HỖ TRỢ CỦA TÔI'
                    : 'ĐĂNG NHẬP ĐỂ GỬI PHIẾU'}
            </Button>

            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => onNavigate(ROUTES.AUTH.ACTIVATE)}
            >
              KÍCH HOẠT TÀI KHOẢN ĐĂNG KÝ TẠI QUẦY
            </Button>

            <div className="border-t border-border-divider pt-[12px] font-sans text-[13px] text-text-muted">
              <p className="font-semibold text-text-primary">Liên hệ trực tiếp:</p>
              <p>Hotline: 1900 6868</p>
              <p>Email: support@kinetra.vn</p>
              <p>Quầy lễ tân: Nguyễn Cơ Thạch, Thủ Đức, TP.HCM</p>
            </div>
          </aside>
        </div>
      </section>
    </PublicLayout>
  )
}
