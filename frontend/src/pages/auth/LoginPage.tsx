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
  onNavigate?: (path: string) => void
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
export function LoginPage({ onNavigate }: LoginPageProps) {
  const { setSession, lastLogoutReason, clearLogoutReason } = useAuth()

  const handleLoginSuccess = useCallback(
    (response: LoginResponse) => {
      setSession(response)
      if (!onNavigate) return
      if (response.mustChangePassword) {
        onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)
      } else {
        onNavigate(getHomeRouteByRole(response.user.role))
      }
    },
    [onNavigate, setSession],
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
    (field: 'phone' | 'password', value: string) => {
      setNavNotice(null)
      clearLogoutReason()
      handleFieldChange(field, value)
    },
    [clearLogoutReason, handleFieldChange],
  )

  const handlePendingRoute = useCallback((screenName: string, routePath: string) => {
    setNavNotice({
      variant: LOGIN_BANNER_VARIANT.Info,
      title: `Màn hình ${screenName} chưa được dựng`,
      description: `Hiện tại mới dựng các màn hình Xác thực (A01 & luồng Đăng xuất UC04). Sau khi dựng xong, nút này sẽ điều hướng tới ${routePath}.`,
    })
  }, [])

  const expiredBanner: LoginBannerState | null =
    lastLogoutReason === LOGOUT_REASON.SessionExpired
      ? {
          variant: LOGIN_BANNER_VARIANT.Warning,
          title: 'Phiên đăng nhập đã hết hạn',
          description: 'Vui lòng đăng nhập lại bằng số điện thoại và mật khẩu của bạn.',
        }
      : null

  const activeBanner = formBanner ?? navNotice ?? expiredBanner

  return (
    <AuthSplitLayout
      visualImage={loginVisualImage}
      visualHeading="QUAY LẠI PHÒNG TẬP"
      visualDescription="Theo dõi lịch buổi học, kế hoạch tập từ Coach, kết quả từng buổi và quản lý gói thành viên của bạn."
      topActionLabel="Quay lại Trang chủ"
      onTopAction={() => handlePendingRoute('Trang chủ (P01)', ROUTES.PUBLIC.HOME)}
      footerNote={
        <>
          Nếu bạn được lễ tân tạo tài khoản tại quầy, hãy chọn{' '}
          <button
            type="button"
            onClick={() => handlePendingRoute('Quên mật khẩu (A04)', ROUTES.AUTH.FORGOT_PASSWORD)}
            className="cursor-pointer underline decoration-border-strong underline-offset-2 transition-colors hover:text-text-primary"
          >
            Quên mật khẩu
          </button>{' '}
          hoặc nhập mã OTP SMS để{' '}
          <button
            type="button"
            onClick={() =>
              handlePendingRoute('Kích hoạt tài khoản (A03)', ROUTES.AUTH.ACTIVATE)
            }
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
        onForgotPassword={() =>
          handlePendingRoute('Quên mật khẩu (A04)', ROUTES.AUTH.FORGOT_PASSWORD)
        }
        onRegister={() => handlePendingRoute('Đăng ký (A02)', ROUTES.AUTH.REGISTER)}
        onActivateAccount={() =>
          handlePendingRoute('Kích hoạt tài khoản (A03)', ROUTES.AUTH.ACTIVATE)
        }
      />
    </AuthSplitLayout>
  )
}
