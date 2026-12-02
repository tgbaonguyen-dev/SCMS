import { useCallback, useEffect, useRef, useMemo, useState, type ReactNode } from 'react'
import { LOGOUT_REASON, type AuthSession, type LogoutReason } from '@/features/auth/types/auth.types'
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from '@/lib/http/sessionStorage'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { env } from '@/config/env'
import { getMockSession } from '@/features/auth/api/authApi'
import { isMockRefreshPaused } from '@/features/auth/api/mockSessionRefresh'
import { AuthContext, type AuthContextValue } from './authContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<AuthSession | null>(() => readStoredSession())
  const [ready, setReady] = useState(() => !env.useMockAuth || !readStoredSession())
  const [verificationFailed, setVerificationFailed] = useState(false)
  const [verificationAttempt, setVerificationAttempt] = useState(0)
  const current = useRef(session)
  const [lastLogoutReason, setLastLogoutReason] = useState<LogoutReason | null>(null)

  const setSession = useCallback((nextSession: AuthSession) => {
    current.current = nextSession
    writeStoredSession(nextSession)
    setReady(true)
    setVerificationFailed(false)
    setSessionState(nextSession)
    setLastLogoutReason(null)
  }, [])

  const markPasswordChanged = useCallback(() => {
    setSessionState((prev) => {
      if (!prev) return prev
      const updated: AuthSession = { ...prev, mustChangePassword: false }
      current.current = updated
      writeStoredSession(updated)
      return updated
    })
  }, [])

  const clearSession = useCallback((reason?: LogoutReason) => {
    current.current = null
    setReady(true)
    clearStoredSession()
    setSessionState(null)
    if (reason) {
      setLastLogoutReason(reason)
    }
  }, [])

  const clearLogoutReason = useCallback(() => {
    setLastLogoutReason(null)
  }, [])

  useEffect(() => {
    const expire = (event: Event) => {
      const { detail: token } = event as CustomEvent<string>
      if (current.current?.accessToken === token && !isMockRefreshPaused()) clearSession(LOGOUT_REASON.SessionExpired)
    }
    window.addEventListener('scms:unauthorized', expire)
    return () => window.removeEventListener('scms:unauthorized', expire)
  }, [clearSession])

  const token = session?.accessToken
  useEffect(() => {
    if (!token) return
    let active = true
    let pending = false
    async function refresh() {
      const previous = current.current
      if (pending || !previous || previous.accessToken !== token) return
      if (Date.parse(previous.expiresAt) <= Date.now()) {
        clearSession(LOGOUT_REASON.SessionExpired)
        return
      }
      if (!env.useMockAuth || isMockRefreshPaused()) return
      pending = true
      try {
        const updated = await getMockSession()
        if (!active || current.current?.accessToken !== token) return
        if (updated.user.id !== previous.user.id) {
          clearSession(LOGOUT_REASON.SessionExpired)
          return
        }
        if (JSON.stringify(current.current) !== JSON.stringify(updated)) setSession(updated)
        else {
          setVerificationFailed(false)
          setReady(true)
        }
      } catch {
        // The HTTP client handles 401. Keep polling after transient failures.
        if (active && current.current?.accessToken === token) setVerificationFailed(true)
      } finally {
        pending = false
      }
    }
    void refresh()
    const interval = window.setInterval(() => { void refresh() }, 1000)
    return () => { active = false; window.clearInterval(interval) }
  }, [token, clearSession, setSession, verificationAttempt])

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

  if (!ready) {
    if (!verificationFailed) return <p role="status" className="p-6">Đang xác minh phiên…</p>
    return <div className="grid justify-items-start gap-3 p-6">
      <p role="alert">Không thể xác minh phiên. Vui lòng thử lại.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setVerificationAttempt((attempt) => attempt + 1)}>Thử lại</Button>
        <Button variant="secondary" onClick={() => {
          clearSession()
          window.location.assign(ROUTES.AUTH.LOGIN)
        }}>Về đăng nhập</Button>
      </div>
    </div>
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
