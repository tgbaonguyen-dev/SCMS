import { useCallback, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { refreshTokenApi } from '@/features/auth/api/authApi'
import { LOGOUT_REASON, type AuthSession, type LogoutReason } from '@/features/auth/types/auth.types'
import { useToast } from '@/hooks/useToast'
import { configureSessionRecovery } from '@/lib/http/httpClient'
import {
  clearStoredSession,
  invalidateSessionRequests,
  isSameSignIn,
  isSignInExpired,
  markSignInExpired,
  readStoredSession,
  subscribeToStoredSession,
  writeStoredSession,
} from '@/lib/http/sessionStorage'
import { AuthContext, type AuthContextValue } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() => readStoredSession())
  const [lastLogoutReason, setLastLogoutReason] = useState<LogoutReason | null>(null)
  const { showToast } = useToast()

  const setSession = useCallback((nextSession: AuthSession) => {
    let updated: AuthSession
    if (nextSession.signInId) {
      // An update of an existing sign-in, possibly built from a copy older than the stored tokens.
      const stored = readStoredSession()
      if (!stored || !isSameSignIn(stored, nextSession)) return
      updated = { ...stored, user: nextSession.user }
    } else {
      invalidateSessionRequests()
      updated = { ...nextSession, signInId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` }
    }
    writeStoredSession(updated)
    setSessionState(updated)
    setLastLogoutReason(null)
  }, [])

  const markPasswordChanged = useCallback(() => {
    setSessionState((prev) => {
      if (!prev) return prev
      // Update the stored copy: another tab may have rotated the tokens already.
      const stored = readStoredSession()
      if (!stored || !isSameSignIn(stored, prev)) return prev
      const updated: AuthSession = { ...stored, mustChangePassword: false }
      writeStoredSession(updated)
      return updated
    })
  }, [])

  const clearSession = useCallback((reason?: LogoutReason) => {
    invalidateSessionRequests()
    clearStoredSession()
    setSessionState(null)
    if (reason) {
      setLastLogoutReason(reason)
    }
  }, [])

  const showExpiredToast = useCallback(() => {
    showToast({
      variant: 'warning',
      title: 'Phiên đăng nhập đã hết hạn',
      description: 'Vui lòng đăng nhập lại để tiếp tục sử dụng hệ thống.',
    })
  }, [showToast])

  useLayoutEffect(() => subscribeToStoredSession((previous) => {
    const stored = readStoredSession()
    setSessionState(stored)
    // Another tab found this sign-in expired: handle it here the same way.
    if (!stored && previous && isSignInExpired(previous)) {
      setLastLogoutReason(LOGOUT_REASON.SessionExpired)
      showExpiredToast()
    } else {
      setLastLogoutReason(null)
    }
  }), [showExpiredToast])

  useLayoutEffect(() => configureSessionRecovery({
    refresh: refreshTokenApi,
    rotate: (updated) => {
      writeStoredSession(updated)
      setSessionState(updated)
    },
    expire: () => {
      markSignInExpired(readStoredSession())
      clearSession(LOGOUT_REASON.SessionExpired)
      showExpiredToast()
    },
    requirePasswordChange: () => {
      const current = readStoredSession()
      if (!current || current.mustChangePassword) return
      const updated = { ...current, mustChangePassword: true }
      writeStoredSession(updated)
      setSessionState(updated)
    },
  }), [clearSession, showExpiredToast])

  const clearLogoutReason = useCallback(() => {
    setLastLogoutReason(null)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: session !== null,
      lastLogoutReason,
      setSession,
      markPasswordChanged,
      clearSession,
      clearLogoutReason,
    }),
    [session, lastLogoutReason, setSession, markPasswordChanged, clearSession, clearLogoutReason],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
