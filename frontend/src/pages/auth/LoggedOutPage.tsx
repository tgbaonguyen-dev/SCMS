import { useCallback, useState } from 'react'
import loginVisualImage from '@/assets/images/login-visual.png'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ROUTES } from '@/config/routes'
import { LoggedOutView } from '@/features/auth/components/LoggedOutView'
import { LOGOUT_REASON, type LogoutReason } from '@/features/auth/types/auth.types'
import { AuthSplitLayout } from '@/layouts/AuthLayout/AuthSplitLayout'

export interface LoggedOutPageProps {
  reason?: LogoutReason
  onNavigate: (path: string) => void
  onStartDemoSession?: () => void
}

/**
 * Screen: UC04 · Đăng xuất — Trạng thái sau khi kết thúc phiên.
 * Note: Per SRS UC04 & Figma (36:30), Logout is triggered directly from the left sidebar UserFooter
 * without a confirmation modal; this screen renders the post-logout state until Landing Page (P01) is built.
 */
export function LoggedOutPage({
  reason = LOGOUT_REASON.Manual,
  onNavigate,
  onStartDemoSession,
}: LoggedOutPageProps) {
  const [notice, setNotice] = useState<string | null>(null)

  const handleGoHome = useCallback(() => {
    setNotice(
      `Trang chủ công khai (P01 — ${ROUTES.PUBLIC.HOME}) chưa được dựng. Khi có P01, UC04 sẽ chuyển thẳng về trang chủ kèm toast "Bạn đã đăng xuất".`,
    )
  }, [])

  return (
    <AuthSplitLayout
      visualImage={loginVisualImage}
      visualHeading="HẸN GẶP LẠI TẠI PHÒNG TẬP"
      visualDescription="Phiên làm việc của bạn đã được đóng an toàn trên thiết bị này. Đăng nhập lại bất cứ lúc nào để tiếp tục theo dõi lịch tập và gói thành viên."
      topActionLabel="Đăng nhập"
      onTopAction={() => onNavigate(ROUTES.AUTH.LOGIN)}
      footerNote="Theo quy định bảo mật SCMS (FR-1.22, NFR-14), thao tác đăng xuất chỉ thu hồi phiên trên thiết bị hiện tại và không ảnh hưởng tới các thiết bị khác."
    >
      <div className="flex w-full flex-col gap-[16px]">
        {notice && (
          <InlineBanner
            variant="info"
            title="Chưa có trang chủ công khai (P01)"
            description={notice}
          />
        )}
        <LoggedOutView
          reason={reason}
          onLoginAgain={() => onNavigate(ROUTES.AUTH.LOGIN)}
          onGoHome={handleGoHome}
          onOpenSessionPreview={onStartDemoSession}
        />
      </div>
    </AuthSplitLayout>
  )
}
