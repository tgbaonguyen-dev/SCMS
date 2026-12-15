import { motion } from 'motion/react'
import heroSupportPhoto from '@/assets/images/hero-support.jpg'
import { Button } from '@/components/ui/Button'
import { AthleticPageHero } from '@/components/ui/motion/ScrollCraft'
import { SpotlightCard } from '@/components/ui/motion/SpotlightCard'
import { ROUTES } from '@/config/routes'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import {
  cancelRefundPolicyLines,
  LATE_OR_WRONG_TRANSFER_NOTE,
} from '@/features/policy/centerPolicy'
import { useRefundCutoffHours } from '@/features/policy/hooks/useRefundCutoffHours'
import { useAuth } from '@/hooks/useAuth'
import { PublicLayout } from '@/layouts/PublicLayout/PublicLayout'

export interface PublicSupportPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
}

function supportTopics(cutoffHours?: number) {
  return [
    {
      tag: 'THANH TOÁN VIETQR',
      title: 'Chuyển khoản trễ, sai số tiền hoặc sai nội dung',
      body: LATE_OR_WRONG_TRANSFER_NOTE,
    },
    {
      tag: 'LỚP HỌC & LỊCH TẬP',
      title: 'Chính sách hủy đăng ký lớp & lớp bị trung tâm hủy',
      body: `${cancelRefundPolicyLines(cutoffHours).join(' ')} Khi trung tâm hủy lớp, học viên đã thanh toán được chọn hoàn tiền 100% hoặc chuyển sang lớp khác trong thời hạn do trung tâm cấu hình (mặc định 7 ngày).`,
    },
    {
      tag: 'TÀI KHOẢN & EMAIL OTP',
      title: 'Kích hoạt tài khoản đăng ký tại quầy hoặc đổi Email',
      body: 'Nếu bạn đăng ký trực tiếp tại quầy lễ tân, chọn "Kích hoạt tài khoản" để nhận mã OTP 6 chữ số qua Email và đặt mật khẩu cá nhân.',
    },
    {
      tag: 'CƠ SỞ VẬT CHẤT',
      title: 'Báo hỏng thiết bị phòng tập',
      body: 'Học viên có thể gửi phiếu hỗ trợ loại "Cơ sở vật chất" kèm tên phòng và thiết bị trong Cổng Học viên để bộ phận kỹ thuật kiểm tra và sửa chữa.',
    },
  ] as const
}

/**
 * Screen: Hỗ trợ công khai | Figma: 03 · Website Screens (25:123)
 */
export function PublicSupportPage({ onNavigate }: PublicSupportPageProps) {
  const { session, isAuthenticated } = useAuth()
  const role = isAuthenticated && session ? session.user.role : null
  const isSupportQueueStaff =
    role === USER_ROLE.Receptionist || role === USER_ROLE.Manager
  const isCoach = role === USER_ROLE.Coach
  // Only a signed-in Manager can read the live cutoff; everyone else sees the neutral wording.
  const topics = supportTopics(useRefundCutoffHours())

  return (
    <PublicLayout activeNav="support" onNavigate={onNavigate}>
      <AthleticPageHero
        imageSrc={heroSupportPhoto}
        imageAlt="Quầy hỗ trợ Kinetra Sports Center"
        imagePosition="center center"
        title="HỖ TRỢ & GIẢI ĐÁP"
        accentSubtitle="HOTLINE 1900 6868"
      />

      <section className="px-6 py-[64px] lg:px-[80px]">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch gap-[24px] lg:grid-cols-[1fr_380px]">
          <div className="grid auto-rows-fr grid-cols-1 gap-[18px] sm:grid-cols-2">
            {topics.map((topic, idx) => (
              <motion.div
                key={topic.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
                className="h-full"
              >
                <SpotlightCard className="h-full rounded-[4px] border border-white/[0.1] bg-[rgba(14,14,16,0.88)] p-[24px] transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-orange/50">
                  <article className="flex h-full flex-col gap-[10px]">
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
                </SpotlightCard>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="h-full"
          >
            <SpotlightCard
              spotlightColor="rgba(255, 122, 0, 0.18)"
              className="h-full rounded-[4px] border border-brand-orange bg-[#0e0e0e] p-[28px] shadow-[0_0_32px_-20px_rgba(255,122,0,0.45)]"
            >
              <aside className="flex h-full flex-col justify-between gap-6">
                <div className="flex flex-col gap-[16px]">
                  <span className="font-sans text-[12px] font-semibold tracking-[0.48px] text-brand-orange uppercase">
                    GỬI PHIẾU HỖ TRỢ TRỰC TUYẾN
                  </span>
                  <h2 className="font-display text-[22px] font-bold leading-[1.25] uppercase text-text-primary">
                    CẦN LỄ TÂN KIỂM TRA ĐƠN HOẶC LỚP HỌC?
                  </h2>
                  <p className="font-sans text-[13px] leading-[1.6] text-text-secondary">
                    {isSupportQueueStaff
                      ? 'Bạn đang đăng nhập bằng tài khoản nhân sự vận hành. Mở hàng đợi phiếu hỗ trợ để tra cứu và phản hồi yêu cầu từ học viên.'
                      : isCoach
                        ? 'Bạn đang đăng nhập bằng tài khoản Huấn luyện viên. Quay về Cổng Huấn luyện viên để theo dõi lớp dạy và học viên.'
                        : 'Đăng nhập vào Cổng Học viên để gửi phiếu hỗ trợ gắn với tài khoản và theo dõi phản hồi từ lễ tân.'}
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
                </div>

                <div className="flex flex-col gap-1 border-t border-border-divider pt-4 font-sans text-[13px] text-text-muted">
                  <p className="font-semibold text-text-primary">Liên hệ trực tiếp</p>
                  <p>Hotline: 1900 6868</p>
                  <p>Email: support@kinetra.vn</p>
                  <p>Quầy lễ tân: Nguyễn Cơ Thạch, Thủ Đức, TP.HCM</p>
                </div>
              </aside>
            </SpotlightCard>
          </motion.div>
        </div>
      </section>
    </PublicLayout>
  )
}
