import { createContext, useContext } from 'react'
import { env } from '@/config/env'
import { DEFAULT_MOCK_PERMISSIONS_BY_ROLE, hasPermissionCode } from '@/config/portalAccess'
import { useAuth } from '@/hooks/useAuth'

export interface PortalPermissionsContextValue {
  permissions: readonly string[] | undefined
  hasPermission: (code: string) => boolean
}

export const PortalPermissionsContext = createContext<PortalPermissionsContextValue | null>(null)

/**
 * Reads live RBAC permissions from InternalPortalRoute (/api/auth/me).
 * Falls back to session.user.permissions or role defaults when running in mock auth mode.
 */
export function usePortalPermissionCheck(): PortalPermissionsContextValue {
  const ctx = useContext(PortalPermissionsContext)
  const { session } = useAuth()

  if (ctx) return ctx

  const fallbackPermissions =
    session?.user.permissions && session.user.permissions.length > 0
      ? session.user.permissions
      : env.useMockAuth && session
        ? (DEFAULT_MOCK_PERMISSIONS_BY_ROLE[session.user.role] ?? [])
        : []

  return {
    permissions: fallbackPermissions,
    hasPermission: (code: string) => hasPermissionCode(fallbackPermissions, code),
  }
}
