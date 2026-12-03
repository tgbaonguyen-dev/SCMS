import { canAccessPortalRoute, internalRoutes } from '@/config/portalAccess'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import type { DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'

/**
 * Compatibility export for pages that still build their own Manager sidebar (open PR #53).
 * Entries come from the shared policy in config/portalAccess; do not list routes here.
 * Remove once those pages render inside InternalPortalLayout.
 */
export function managerManagementNav(path: string, navigate: (path: string) => void): DashboardNavItem[] {
  return internalRoutes
    .filter((route) => route.role === USER_ROLE.Manager &&
      canAccessPortalRoute(route, USER_ROLE.Manager, []))
    .map((route) => ({
      id: route.path,
      label: route.label,
      active: route.path === path,
      onClick: () => navigate(route.path),
    }))
}
