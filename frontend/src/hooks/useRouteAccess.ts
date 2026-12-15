import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { canAccessPortalRoute, internalRoutes } from '@/config/portalAccess'
import { useAuth } from '@/hooks/useAuth'

/**
 * Whether the signed-in staff user may open a staff route: the same registry and the same live permission list that guard
 * the route and build the sidebar. Use it to hide shortcuts and cards that lead to a guarded page.
 */
export function useRouteAccess(): (path: string) => boolean {
  const { session } = useAuth()
  const { permissions } = usePortalPermissionCheck()
  return (path) => {
    if (!session) return false
    const route = internalRoutes.find((entry) => entry.path === path.split('?')[0])
    return route !== undefined && canAccessPortalRoute(route, session.user.role, permissions)
  }
}
