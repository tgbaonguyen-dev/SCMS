import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { LOGOUT_REASON, type LogoutReason } from '../types/auth.types'

export interface LoggedOutViewProps {
  reason: LogoutReason
  onLoginAgain: () => void
  onGoHome: () => void
  onOpenSessionPreview?: () => void
}

/**
 * Presentational view shown right after UC04 logout (or session expiration),
 * following the Hyperfit Aesthetic design language until Landing Page (P01) is built.
 */
export function LoggedOutView({
  reason,
  onLoginAgain,
  onGoHome,
  onOpenSessionPreview,
}: LoggedOutViewProps) {
  const isExpired = reason === LOGOUT_REASON.SessionExpired
  const isUnconfirmed = reason === LOGOUT_REASON.ManualUnconfirmed

  return (
    <div className="flex w-full flex-col items-start gap-[22px]">
      <div className="flex flex-col items-start gap-[8px]">
        <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
          {isExpired ? 'Phiên làm việc kết thúc' : 'Đăng xuất thành công'}
        </p>
        <h1 className="font-display text-[32px] font-bold uppercase leading-[1.2] text-text-primary sm:text-[40px]">
          {isExpired ? 'PHIÊN ĐĂNG NHẬP ĐÃ HẾT HẠN' : 'BẠN ĐÃ ĐĂNG XUẤT'}
        </h1>
        <p className="font-sans text-[14px] font-normal leading-[1.55] text-text-secondary">
          {isExpired
            ? 'Phiên đăng nhập trên thiết bị này đã hết hiệu lực hoặc bị thu hồi từ máy chủ. Vui lòng đăng nhập lại để tiếp tục.'
            : isUnconfirmed
              ? 'Phiên đã được xóa trên thiết bị này nhưng chưa xác nhận được việc thu hồi ở máy chủ. Phiên phía máy chủ sẽ tự hết hạn.'
              : 'Phiên đăng nhập trên thiết bị hiện tại đã được thu hồi. Các phiên trên thiết bị khác không bị ảnh hưởng.'}
        </p>
      </div>

      <InlineBanner
        variant={isExpired || isUnconfirmed ? 'warning' : 'success'}
        title={isExpired ? 'Cần xác thực lại tài khoản' : 'Đã xóa thông tin phiên cục bộ'}
        description={
          isExpired
            ? 'Vì lý do bảo mật (NFR-14), mọi yêu cầu sử dụng phiên cũ sẽ bị máy chủ từ chối.'
            : 'Bạn có thể đăng nhập lại bất cứ lúc nào hoặc quay về trang thông tin công khai của Kinetra.'
        }
      />

      <div className="flex w-full flex-col gap-[12px]">
        <Button type="button" variant="primary" fullWidth onClick={onLoginAgain}>
          ĐĂNG NHẬP LẠI
        </Button>

        <Button type="button" variant="secondary" fullWidth onClick={onGoHome}>
          VỀ TRANG CHỦ CÔNG KHAI
        </Button>
      </div>

      {onOpenSessionPreview && (
        <div className="flex flex-wrap items-center gap-[8px] font-sans text-[13px] font-medium leading-[1.5]">
          <span className="text-text-muted">Chế độ kiểm thử FE (chưa có backend):</span>
          <button
            type="button"
            onClick={onOpenSessionPreview}
            className="cursor-pointer text-brand-orange transition-opacity hover:opacity-85"
          >
            Mở Sidebar có nút Đăng xuất (UC04)
          </button>
        </div>
      )}
    </div>
  )
}
