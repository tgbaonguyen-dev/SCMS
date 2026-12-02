import type { AuthSession } from '@/features/auth/types/auth.types'

const SESSION_STORAGE_KEY = 'scms.auth.session'

export function readStoredSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    if (
      !parsed ||
      typeof parsed.accessToken !== 'string' ||
      !Number.isFinite(Date.parse(parsed.expiresAt)) ||
      Date.parse(parsed.expiresAt) <= Date.now() ||
      !parsed.user ||
      typeof parsed.user.email !== 'string' ||
      !parsed.user.email.trim()
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function writeStoredSession(session: AuthSession): void {
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota / private-mode write errors
  }
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors
  }
}
