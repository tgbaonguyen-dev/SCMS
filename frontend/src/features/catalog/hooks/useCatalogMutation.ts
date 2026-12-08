import { useRef, useState } from 'react'
import { ApiError } from '@/lib/http/httpClient'

export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Không thể thực hiện thao tác. Vui lòng thử lại.'
  const details = Object.values(error.fieldErrors ?? {}).flat()
  return details.length ? details.join(' ') : error.message
}

/** One write at a time; failures stay on the screen that started them (including 403). */
export function useCatalogMutation() {
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  async function run(task: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(undefined)
    try {
      await task()
    } catch (failure) {
      setError(describeError(failure))
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return { pending, error, run, clearError: () => setError(undefined) }
}
