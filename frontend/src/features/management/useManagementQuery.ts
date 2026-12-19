import { useEffect, useState } from 'react'
import { isAccessDenied } from '@/config/portalAccess'
import { ApiError } from '@/lib/http/httpClient'
import type { ManagementResource } from './managementQuery'

export function useManagementQuery<T>(
  load?: (signal: AbortSignal) => Promise<T>,
  // Auxiliary reads (e.g. filter options) report every failure locally, including FORBIDDEN.
  { auxiliary = false }: { auxiliary?: boolean } = {},
) {
  const [result, setResult] = useState<{
    load: typeof load
    resource: ManagementResource<T>
    denial?: unknown
  }>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    void load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ load, resource: { status: 'ready', data } })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof ApiError
          ? error.message
          : 'Không thể tải dữ liệu. Vui lòng thử lại.'
        setResult({ load, resource: { status: 'error', message },
          denial: !auxiliary && isAccessDenied(error) ? error : undefined })
      },
    )
    return () => controller.abort()
  }, [attempt, auxiliary, load])

  // A denied page read replaces the whole portal with X02 (PageErrorBoundary).
  // Auxiliary reads, writes and other failures stay on the owning screen.
  if (load && result?.load === load && result.denial) throw result.denial

  const resource: ManagementResource<T> = load
    ? (result?.load === load ? result.resource : { status: 'loading' })
    : { status: 'unavailable' }

  function retry() {
    setResult(undefined)
    refresh()
  }

  // Revalidate in place so an open form keeps its draft and focus.
  function refresh() {
    setAttempt((previous) => previous + 1)
  }

  return { resource, retry, refresh }
}
