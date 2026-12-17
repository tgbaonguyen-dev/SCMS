import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'

/** Restore filters only for the same browser history entry and signed-in user. */
export function useListState<T extends object>(initial: T) {
  const { session } = useAuth()
  const owner = session?.signInId ?? session?.user.id
  const [url] = useState(() => window.location.href)
  const [filters, setFilters] = useState<T>(() => {
    const saved = window.history.state?.listState
    return owner && saved?.owner === owner && saved.url === url ? saved.filters : initial
  })

  useEffect(() => {
    if (window.location.href !== url) return
    window.history.replaceState({
      ...window.history.state,
      listState: { owner, url, filters },
    }, '', url)
  }, [owner, url, filters])

  return [filters, setFilters] as const
}

export function returnToList(path: string, onNavigate: (path: string) => void) {
  if (window.history.state?.returnList === path) {
    window.history.back()
  } else {
    onNavigate(path)
  }
}
