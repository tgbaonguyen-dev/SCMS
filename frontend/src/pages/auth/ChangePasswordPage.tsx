import { ROUTES } from '@/config/routes'
import { ChangePasswordForm } from '@/features/auth/components/ChangePasswordForm'
import { useChangePassword } from '@/features/auth/hooks/useChangePassword'
import { useLogout } from '@/features/auth/hooks/useLogout'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { AuthCardLayout } from '@/layouts/AuthLayout/AuthCardLayout'

export interface ChangePasswordPageProps {
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function getPortalRouteByRole(role?: string): string {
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
 * Screen: A05 · Đổi mật khẩu | UC06 | Figma: 29:313 (normal) & 79:133 (forced first-time staff login)
 */
export function ChangePasswordPage({ onNavigate, onLoggedOut }: ChangePasswordPageProps) {
  const { session, isAuthenticated } = useAuth()
  const isForcedFirstLogin = Boolean(session?.mustChangePassword)

  const { logout, isLoggingOut } = useLogout({ onLoggedOut })
  const { values, fieldErrors, banner, isSubmitting, handleFieldChange, handleSubmit } =
    useChangePassword({
      onSuccess: () => {
        onNavigate(getPortalRouteByRole(session?.user.role))
      },
    })

  const handleTopRightClick = () => {
    if (isForcedFirstLogin) {
      // UC06 Exc 1: Staff using temporary password can choose Logout instead of changing now
      void logout()
      return
    }
    if (isAuthenticated) {
      onNavigate(getPortalRouteByRole(session?.user.role))
      return
    }
    onNavigate(ROUTES.AUTH.LOGIN)
  }

  const topRightLabel = isForcedFirstLogin
    ? isLoggingOut
      ? 'Đang đăng xuất...'
      : 'Đăng xuất'
    : isAuthenticated
      ? 'Quay lại cổng làm việc'
      : 'Quay lại Đăng nhập'

  return (
    <AuthCardLayout topRightLabel={topRightLabel} onTopRightClick={handleTopRightClick}>
      <ChangePasswordForm
        isForcedFirstLogin={isForcedFirstLogin}
        values={values}
        fieldErrors={fieldErrors}
        banner={banner}
        isSubmitting={isSubmitting}
        onFieldChange={handleFieldChange}
        onSubmit={() => {
          void handleSubmit()
        }}
      />
    </AuthCardLayout>
  )
}
