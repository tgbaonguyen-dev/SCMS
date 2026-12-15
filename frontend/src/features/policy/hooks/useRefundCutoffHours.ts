import { useEffect, useState } from 'react'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { getSystemSettingsApi } from '@/features/reporting/api/managerApi'
import { useAuth } from '@/hooks/useAuth'
import { parseRefundCutoffHours, REFUND_CUTOFF_SETTING_KEY } from '../centerPolicy'

/**
 * The live refund cutoff in hours, or undefined when it cannot be read. Only the Manager may read system settings
 * (`GET /api/system-settings`), so every other visitor, and a Manager whose read fails, gets undefined and the screens fall
 * back to the neutral "configured by the center, default 24 hours" wording. Never defaults to 24 here.
 */
export function useRefundCutoffHours(enabled = true): number | undefined {
  const { session, isAuthenticated } = useAuth()
  const isManager = isAuthenticated && session?.user.role === USER_ROLE.Manager
  const [state, setState] = useState<{ key: string; hours: number | undefined }>()
  const accountKey = isManager && session ? String(session.user.id) : undefined

  useEffect(() => {
    if (!enabled || !accountKey) return
    const controller = new AbortController()
    void getSystemSettingsApi(controller.signal)
      .then((items) => {
        if (controller.signal.aborted) return
        const row = items.find((item) => item.key === REFUND_CUTOFF_SETTING_KEY)
        setState({ key: accountKey, hours: parseRefundCutoffHours(row?.value) })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key: accountKey, hours: undefined })
      })
    return () => controller.abort()
  }, [enabled, accountKey])

  return accountKey && state?.key === accountKey ? state.hours : undefined
}
