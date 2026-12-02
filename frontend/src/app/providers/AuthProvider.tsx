import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { AuthSession, LogoutReason } from '@/features/auth/types/auth.types'
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from '@/lib/http/sessionStorage'
import { AuthContext, type AuthContextValue } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() => readStoredSession())
  const [lastLogoutReason, setLastLogoutReason] = useState<LogoutReason | null>(null)

  const setSession = useCallback((nextSession: AuthSession) => {
    writeStoredSession(nextSession)
    setSessionState(nextSession)
    setLastLogoutReason(null)
  }, [])

  const markPasswordChanged = useCallback(() => {
    setSessionState((prev) => {
      if (!prev) return prev
      const updated: AuthSession = { ...prev, mustChangePassword: false }
      writeStoredSession(updated)
      return updated
    })
  }, [])

  const clearSession = useCallback((reason?: LogoutReason) => {
    clearStoredSession()
    setSessionState(null)
    if (reason) {
      setLastLogoutReason(reason)
    }
  }, [])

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
