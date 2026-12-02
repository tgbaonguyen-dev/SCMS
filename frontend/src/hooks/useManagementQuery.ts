import { useEffect, useState } from 'react'

interface QueryResult<T> {
  load: () => Promise<T>
  revision: number
  value?: T
  error: string
}

export function useManagementQuery<T>(load: () => Promise<T>) {
  const [result, setResult] = useState<QueryResult<T>>()
  const [revision, setRevision] = useState(0)
  const currentResult = result?.load === load && result.revision === revision ? result : undefined

  useEffect(() => {
    let active = true
    load().then(
      (value) => { if (active) setResult({ load, revision, value, error: '' }) },
      (cause: unknown) => {
        if (!active) return
        const error = cause instanceof Error ? cause.message : 'Không tải được dữ liệu.'
        setResult({ load, revision, error })
      },
    )
    return () => { active = false }
  }, [load, revision])

  return {
    value: currentResult?.value,
    error: currentResult?.error ?? '',
    pending: !currentResult,
    reload: () => setRevision((previous) => previous + 1),
  }
}
