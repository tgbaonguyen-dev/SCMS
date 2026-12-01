import { useCallback, useState } from 'react'
import loginVisualImage from '@/assets/images/login-visual.png'
import { ROUTES } from '@/config/routes'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { useLoginForm } from '@/features/auth/hooks/useLoginForm'
import {
  LOGIN_BANNER_VARIANT,
  type LoginBannerState,
} from '@/features/auth/types/auth.types'
import { AuthSplitLayout } from '@/layouts/AuthLayout/AuthSplitLayout'

/**
 * Screen: A01 · Đăng nhập | UC03 | Figma: 03 · Website Screens (25:234) & 08 · UI States (79:81)
 * Thin page container wiring AuthSplitLayout + useLoginForm + LoginForm.
 */
export function LoginPage() {
  const {
    values,
    fieldErrors,
    banner: formBanner,
    isSubmitting,
    handleFieldChange,
    handleSubmit,
  } = useLoginForm()

  const [navNotice, setNavNotice] = useState<LoginBannerState | null>(null)

  const handleFieldChangeWithReset = useCallback(
    (field: 'phone' | 'password', value: string) => {
      setNavNotice(null)
      handleFieldChange(field, value)
    },
    [handleFieldChange],
  )

  const handlePendingRoute = useCallback((screenName: string, routePath: string) => {
    setNavNotice({
      variant: LOGIN_BANNER_VARIANT.Info,
      title: `Màn hình ${screenName} chưa được nối router`,
      description: `Hiện tại mới dựng trước màn hình Đăng nhập (A01). Sau khi gắn router, nút này sẽ điều hướng tới ${routePath}.`,
    })
  }, [])

  const activeBanner = formBanner ?? navNotice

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
