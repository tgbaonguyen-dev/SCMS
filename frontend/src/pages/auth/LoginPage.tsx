import { useCallback, useState } from 'react'
import loginVisualImage from '@/assets/images/login-visual.png'
import { ROUTES } from '@/config/routes'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { useLoginForm } from '@/features/auth/hooks/useLoginForm'
import {
  LOGIN_BANNER_VARIANT,
  LOGOUT_REASON,
  USER_ROLE,
  type LoginBannerState,
  type LoginResponse,
} from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { AuthSplitLayout } from '@/layouts/AuthLayout/AuthSplitLayout'

export interface LoginPageProps {
  onNavigate: (path: string, prefillEmail?: string) => void
  onResumeSession?: (response: LoginResponse) => boolean
}

function getHomeRouteByRole(role: LoginResponse['user']['role']): string {
  switch (role) {
    case USER_ROLE.Manager:
      return ROUTES.MANAGER.HOME
    case USER_ROLE.Receptionist:
      return ROUTES.RECEPTION.HOME
    case USER_ROLE.Coach:
      return ROUTES.COACH.HOME
    default:
      return ROUTES.MEMBER.HOME
  }
}

/**
 * Screen: A01 · Đăng nhập | UC03 | Figma: 03 · Website Screens (25:234) & 08 · UI States (79:81)
 * Thin page container wiring AuthSplitLayout + useLoginForm + LoginForm.
 */
export function LoginPage({ onNavigate, onResumeSession }: LoginPageProps) {
  const { setSession, lastLogoutReason, clearLogoutReason } = useAuth()

  const handleLoginSuccess = useCallback(
    (response: LoginResponse) => {
      setSession(response)
      if (response.mustChangePassword) {
        onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)
      } else if (!onResumeSession?.(response)) {
        onNavigate(getHomeRouteByRole(response.user.role))
      }
    },
    [onNavigate, onResumeSession, setSession],
  )

  const {
    values,
    fieldErrors,
    banner: formBanner,
    isSubmitting,
    handleFieldChange,
    handleSubmit,
  } = useLoginForm({ onSuccess: handleLoginSuccess })

  const [navNotice, setNavNotice] = useState<LoginBannerState | null>(null)

  const handleFieldChangeWithReset = useCallback(
    (field: 'email' | 'password', value: string) => {
      setNavNotice(null)
      handleFieldChange(field, value)
    },
    [handleFieldChange],
  )

  const handlePendingHome = useCallback(() => {
    setNavNotice({
      variant: LOGIN_BANNER_VARIANT.Info,
      title: 'Trang chủ công khai (P01) chưa được dựng',
      description:
        'Hiện tại đã hoàn thiện toàn bộ cụm Auth (A01–A05 & Đăng xuất UC04). Trang chủ công khai sẽ được nối ở bước tiếp theo.',
    })
  }, [])

  const expiredBanner: LoginBannerState | null =
    lastLogoutReason === LOGOUT_REASON.EmailChanged
      ? {
          variant: LOGIN_BANNER_VARIANT.Info,
          title: 'Đã đổi Email đăng nhập thành công',
          description:
            'Toàn bộ phiên đăng nhập trên các thiết bị khác đã được thu hồi. Vui lòng đăng nhập lại bằng địa chỉ Email mới của bạn.',
        }
      : lastLogoutReason === LOGOUT_REASON.SessionExpired
        ? {
            variant: LOGIN_BANNER_VARIANT.Warning,
            title: 'Phiên đăng nhập đã hết hạn',
            description: 'Vui lòng đăng nhập lại bằng địa chỉ email và mật khẩu của bạn.',
          }
        : null

  const activeBanner = formBanner ?? navNotice ?? expiredBanner

  return (
    <AuthSplitLayout
      visualImage={loginVisualImage}
      visualHeading="QUAY LẠI PHÒNG TẬP"
      visualDescription="Theo dõi lịch buổi học, kế hoạch tập từ Coach, kết quả từng buổi và quản lý gói thành viên của bạn."
      topActionLabel="Quay lại Trang chủ"
      onTopAction={handlePendingHome}
      footerNote={
        <>
          Nếu bạn được lễ tân tạo tài khoản tại quầy, hãy chọn{' '}
          <button
            type="button"
            onClick={() => onNavigate(ROUTES.AUTH.FORGOT_PASSWORD)}
            className="cursor-pointer underline decoration-border-strong underline-offset-2 transition-colors hover:text-text-primary"
          >
            Quên mật khẩu
          </button>{' '}
          hoặc nhập mã OTP Email để{' '}
          <button
            type="button"
            onClick={() => onNavigate(ROUTES.AUTH.ACTIVATE, values.email)}
            className="cursor-pointer underline decoration-border-strong underline-offset-2 transition-colors hover:text-text-primary"
          >
            kích hoạt lần đầu
          </button>
          .
        </>
      }
    >
      <LoginForm
        values={values}
        fieldErrors={fieldErrors}
        banner={activeBanner}
        isSubmitting={isSubmitting}
        onFieldChange={handleFieldChangeWithReset}
        onSubmit={() => {
          setNavNotice(null)
          clearLogoutReason()
          void handleSubmit()
        }}
        onForgotPassword={() => onNavigate(ROUTES.AUTH.FORGOT_PASSWORD)}
        onRegister={() => onNavigate(ROUTES.AUTH.REGISTER, values.email)}
        onActivateAccount={() => onNavigate(ROUTES.AUTH.ACTIVATE, values.email)}
      />
    </AuthSplitLayout>
  )
}
