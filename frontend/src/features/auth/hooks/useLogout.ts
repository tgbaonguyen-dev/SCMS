import { useCallback, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { getSessionVersion } from '@/lib/http/sessionStorage'
import { logoutApi } from '../api/authApi'
import { LOGOUT_REASON, type LogoutReason } from '../types/auth.types'

interface UseLogoutOptions {
  onLoggedOut?: (reason: LogoutReason) => void
}

/**
 * UC04 — Logout business logic (FR-1.22, NFR-14, Appendix E #10 & #11):
 * - No confirmation step required for logout.
 * - Sends session revocation request for the current device only.
 * - An already revoked session (Alt 2) counts as logged out. If the server cannot confirm
 *   (Exc 1: unreachable or failing), the local session is still cleared and the user is told.
 * - Also exposes handleSessionExpired() for UC04 Alt 1.
 */
export function useLogout(options: UseLogoutOptions = {}) {
  const { onLoggedOut } = options
  const { clearSession } = useAuth()
  const { showToast } = useToast()
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const logout = useCallback(async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)

    let confirmed = false

    const request = logoutApi()
    const version = getSessionVersion()
    try {
      await request
      confirmed = true
    } catch {
      // UC04 Exc 1: the local session is cleared below either way.
    } finally {
      setIsLoggingOut(false)
      // A later sign-in or logout owns the currently stored session.
      if (version === getSessionVersion()) {
        const reason = confirmed ? LOGOUT_REASON.Manual : LOGOUT_REASON.ManualUnconfirmed
        clearSession(reason)

        showToast({
          variant: confirmed ? 'success' : 'warning',
          title: 'Bạn đã đăng xuất',
          description: confirmed
            ? 'Phiên đăng nhập trên thiết bị hiện tại đã được thu hồi an toàn.'
            : 'Đã xóa phiên đăng nhập trên thiết bị này. Phiên phía máy chủ sẽ tự hết hạn.',
        })

        onLoggedOut?.(reason)
      }
    }
  }, [clearSession, isLoggingOut, onLoggedOut, showToast])

  const handleSessionExpired = useCallback(() => {
    clearSession(LOGOUT_REASON.SessionExpired)
    showToast({
      variant: 'warning',
      title: 'Phiên đăng nhập đã hết hạn',
      description: 'Vui lòng đăng nhập lại để tiếp tục sử dụng hệ thống.',
    })
    onLoggedOut?.(LOGOUT_REASON.SessionExpired)
  }, [clearSession, onLoggedOut, showToast])

  return {
    logout,
    handleSessionExpired,
    isLoggingOut,
  }
}
