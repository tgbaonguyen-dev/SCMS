import { createContext, useCallback, useMemo, useState, type ReactNode } from 'react'
import type { AuthSession, LogoutReason } from '@/features/auth/types/auth.types'
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from '@/lib/http/sessionStorage'

export interface AuthContextValue {
  session: AuthSession | null
  isAuthenticated: boolean
  lastLogoutReason: LogoutReason | null
  setSession: (nextSession: AuthSession) => void
  clearSession: (reason?: LogoutReason) => void
  clearLogoutReason: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() => readStoredSession())
  const [lastLogoutReason, setLastLogoutReason] = useState<LogoutReason | null>(null)

  const setSession = useCallback((nextSession: AuthSession) => {
    writeStoredSession(nextSession)
    setSessionState(nextSession)
    setLastLogoutReason(null)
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
      clearSession,
      clearLogoutReason,
    }),
    [session, lastLogoutReason, setSession, clearSession, clearLogoutReason],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
