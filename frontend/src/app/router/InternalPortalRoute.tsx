import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { env } from '@/config/env'
import {
  canAccessPortalRoute,
  DEFAULT_MOCK_PERMISSIONS_BY_ROLE,
  hasPermissionCode,
  internalRoutes,
  isAccessDenied,
  portalRoleFor,
  type InternalRoute,
} from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import { getCurrentUserApi } from '@/features/auth/api/authApi'
import type { AuthSession, LogoutReason } from '@/features/auth/types/auth.types'
import { InternalPortalLayout } from '@/layouts/DashboardLayout/InternalPortalLayout'
import { ErrorPage } from '@/pages/shared/ErrorPage'
import { PortalPermissionsContext } from './portalPermissionsContext'

type PermissionResult =
  | { kind: 'ready'; permissions: unknown }
  | { kind: 'loading' | 'failed' | 'denied' }

function usePortalPermissions(session: AuthSession, route: InternalRoute) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ scope: string; key: string; value: PermissionResult }>()
  const { accessToken, user, mustChangePassword, signInId } = session
  const { id, role } = user
  const requiresPermissions = portalRoleFor(route, role) !== undefined &&
    (Boolean(route.permission) || internalRoutes.some((entry) => entry.role === role && entry.permission))
  const scope = JSON.stringify([signInId, id, role, route.path])
  const key = JSON.stringify([scope, accessToken, attempt])

  useEffect(() => {
    if (!requiresPermissions || env.useMockAuth || mustChangePassword) return
    const controller = new AbortController()
    void getCurrentUserApi(controller.signal).then((account) => {
      if (controller.signal.aborted) return
      setResult({ scope, key, value: account.id === id && account.role === role
        ? { kind: 'ready', permissions: account.permissions }
        : { kind: 'denied' } })
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setResult({ scope, key, value: isAccessDenied(error)
        ? { kind: 'denied' }
        : { kind: 'failed' } })
    })
    return () => controller.abort()
  }, [id, key, mustChangePassword, requiresPermissions, role, scope])

  const value: PermissionResult = !requiresPermissions || env.useMockAuth
    ? {
        kind: 'ready',
        permissions:
          user.permissions && user.permissions.length > 0
            ? user.permissions
            : env.useMockAuth
              ? (DEFAULT_MOCK_PERMISSIONS_BY_ROLE[role] ?? [])
              : user.permissions,
      }
    : result?.key === key ? result.value
      // Same sign-in and route (token rotation): keep a granted page mounted while it is checked
      // again. A revoked, denied or failed check replaces it; other results are never reused.
      : result?.scope === scope && result.value.kind === 'ready' ? result.value : { kind: 'loading' }
  return { value, retry: () => setAttempt((previous) => previous + 1) }
}

interface InternalPortalRouteProps {
  session: AuthSession
  route: InternalRoute
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
  children: ReactNode
}

export function InternalPortalRoute({ session, route, onNavigate, onLoggedOut, children }: InternalPortalRouteProps) {
  const { value, retry } = usePortalPermissions(session, route)
  const permissions = value.kind === 'ready' ? value.permissions : undefined
  const allowed = canAccessPortalRoute(route, session.user.role, permissions)
  const portalRole = portalRoleFor(route, session.user.role)
  const permissionList = useMemo(
    () =>
      Array.isArray(permissions) && permissions.every((code): code is string => typeof code === 'string')
        ? permissions
        : undefined,
    [permissions],
  )
  const permissionContextValue = useMemo(
    () => ({
      permissions: permissionList,
      hasPermission: (code: string) => hasPermissionCode(permissionList, code),
    }),
    [permissionList],
  )
  if (!portalRole || value.kind === 'denied' || (value.kind === 'ready' && !allowed)) {
    return <ErrorPage status={403} onNavigate={onNavigate} />
  }

  return (
    <PortalPermissionsContext.Provider value={permissionContextValue}>
      <InternalPortalLayout
      role={portalRole}
      user={session.user}
      permissions={permissions}
      path={route.path}
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      notifications={
        <button
          type="button"
          onClick={() => onNavigate(ROUTES.SHARED.NOTIFICATIONS)}
          className="inline-flex cursor-pointer items-center gap-[6px] rounded-[4px] border border-border-subtle bg-[#151413] px-[12px] py-[6px] font-sans text-[12px] font-medium text-text-primary transition-colors hover:border-brand-orange"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-[15px] w-[15px] fill-none stroke-current stroke-[1.8]"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0h6Z"
            />
          </svg>
          <span>Thông báo</span>
        </button>
      }
    >
      {value.kind === 'loading' && route.permission
        ? <p role="status" className="text-sm text-text-secondary">Đang kiểm tra quyền truy cập…</p>
        : value.kind === 'failed' && route.permission
          ? <InlineBanner variant="error" title="Không thể kiểm tra quyền truy cập"
              description="Vui lòng thử tải lại quyền của phiên đăng nhập."
              actionLabel="Thử lại" onAction={retry} />
          : (
              <Suspense
                fallback={
                  <p role="status" className="text-sm text-text-secondary">
                    Đang tải trang…
                  </p>
                }
              >
                {children}
              </Suspense>
            )}
      </InternalPortalLayout>
    </PortalPermissionsContext.Provider>
  )
}
