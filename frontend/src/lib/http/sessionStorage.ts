import type { AuthSession } from '@/features/auth/types/auth.types'

const SESSION_STORAGE_KEY = 'scms.auth.session'
const EXPIRED_SIGN_IN_KEY = 'scms.auth.expiredSignIn'
let sessionVersion = 0

export function getSessionVersion(): number {
  return sessionVersion
}

export function invalidateSessionRequests(): void {
  sessionVersion += 1
}

/** Same sign-in: its tokens may have rotated, but it was not logged out or replaced. */
export function isSameSignIn(first: AuthSession, second: AuthSession): boolean {
  if (first.signInId || second.signInId) return first.signInId === second.signInId
  // Sessions stored before signInId existed.
  return first.user.id === second.user.id && first.user.email === second.user.email
}

/** Lets other tabs tell an expired sign-in apart from a logout. Call before clearing the session. */
export function markSignInExpired(session: AuthSession | null): void {
  try {
    if (session?.signInId) window.localStorage.setItem(EXPIRED_SIGN_IN_KEY, session.signInId)
  } catch {
    // Ignore storage quota / private-mode write errors
  }
}

export function isSignInExpired(session: AuthSession): boolean {
  try {
    return Boolean(session.signInId) &&
      window.localStorage.getItem(EXPIRED_SIGN_IN_KEY) === session.signInId
  } catch {
    return false
  }
}

export function subscribeToStoredSession(listener: (previous: AuthSession | null) => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea !== window.localStorage) return
    if (event.key !== null && event.key !== SESSION_STORAGE_KEY) return
    // Rotation or a profile update in another tab must not cancel this tab's retries.
    const previous = parseSession(event.oldValue)
    const next = parseSession(event.newValue)
    if (!previous || !next || !isSameSignIn(previous, next)) invalidateSessionRequests()
    listener(previous)
  }
  window.addEventListener('storage', onStorage)
  return () => window.removeEventListener('storage', onStorage)
}

function parseSession(raw: string | null): AuthSession | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as AuthSession
    if (
      !parsed ||
      typeof parsed.accessToken !== 'string' ||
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

export function readStoredSession(): AuthSession | null {
  try {
    return parseSession(window.localStorage.getItem(SESSION_STORAGE_KEY))
  } catch {
    return null
  }
}

export function writeStoredSession(session: AuthSession): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota / private-mode write errors
  }
}

export function clearStoredSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Ignore storage removal errors
  }
}
