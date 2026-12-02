import { createContext } from 'react'
import type { AuthSession, LogoutReason } from '@/features/auth/types/auth.types'

export interface AuthContextValue {
  session: AuthSession | null
  isAuthenticated: boolean
  lastLogoutReason: LogoutReason | null
  setSession: (nextSession: AuthSession) => void
  markPasswordChanged: () => void
  clearSession: (reason?: LogoutReason) => void
  clearLogoutReason: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
