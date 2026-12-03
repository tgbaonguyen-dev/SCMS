import { useEffect, useState } from 'react'
import { ApiError } from '@/lib/http/httpClient'
import type { ManagementResource } from './managementQuery'

export function useManagementQuery<T>(load?: (signal: AbortSignal) => Promise<T>) {
  const [result, setResult] = useState<{
    load: typeof load
    resource: ManagementResource<T>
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
        setResult({ load, resource: { status: 'error', message } })
      },
    )
    return () => controller.abort()
  }, [attempt, load])

  const resource: ManagementResource<T> = load
    ? (result?.load === load ? result.resource : { status: 'loading' })
    : { status: 'unavailable' }

  function retry() {
    setResult(undefined)
    setAttempt((previous) => previous + 1)
  }

  return { resource, retry }
}
