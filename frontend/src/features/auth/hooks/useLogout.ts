import { useCallback, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { ApiError } from '@/lib/http/httpClient'
import { logoutApi } from '../api/authApi'
import { LOGOUT_REASON, type LogoutReason } from '../types/auth.types'

interface UseLogoutOptions {
  onLoggedOut?: (reason: LogoutReason) => void
}

/**
 * UC04 — Logout business logic (FR-1.22, NFR-14, Appendix E #10 & #11):
 * - No confirmation step required for logout.
 * - Sends session revocation request for the current device only.
 * - If the server says session was already revoked (Alt 2) OR network is unreachable (Exc 1),
 *   local session is still cleared unconditionally and treated as logged out.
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

    let offlineFallback = false

    try {
      await logoutApi()
    } catch (error) {
      // UC04 Alt 2 (401/already revoked) & Exc 1 (network offline):
      // Always proceed to clear local session and treat user as logged out.
      if (error instanceof ApiError && error.code === 'NETWORK_ERROR') {
        offlineFallback = true
      }
    } finally {
      clearSession(LOGOUT_REASON.Manual)
      setIsLoggingOut(false)

      showToast({
        variant: 'success',
        title: 'Bạn đã đăng xuất',
        description: offlineFallback
          ? 'Đã xóa phiên đăng nhập trên thiết bị này. Phiên phía máy chủ sẽ tự hết hạn.'
          : 'Phiên đăng nhập trên thiết bị hiện tại đã được thu hồi an toàn.',
      })

      onLoggedOut?.(LOGOUT_REASON.Manual)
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
