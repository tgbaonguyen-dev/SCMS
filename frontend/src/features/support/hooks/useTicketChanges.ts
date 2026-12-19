import { useEffect, useEffectEvent } from 'react'
import { env } from '@/config/env'
import { ApiError, httpRequest } from '@/lib/http/httpClient'

/** One authenticated long poll per open support page, shared by its list and detail. */
export function useTicketChanges(onChange: () => void) {
  const refresh = useEffectEvent(onChange)

  useEffect(() => {
    if (env.useMockApi) return
    let controller: AbortController | undefined
    let timer: number | undefined

    async function listen(signal: AbortSignal) {
      let since: string | undefined
      let delay = 1000
      while (!signal.aborted) {
        try {
          const revision: string = await httpRequest<string>('/api/support-tickets/changes', {
            query: { since }, signal, auth: true,
          })
          if (signal.aborted) return
          if (!revision) throw new Error('Missing ticket revision')
          // On connect, close the race between the initial read and subscribing.
          if (revision !== since) refresh()
          since = revision
          delay = 1000
        } catch (error) {
          if (signal.aborted) return
          if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
            refresh()
            return
          }
          since = undefined
          await new Promise<void>(resolve => { timer = window.setTimeout(resolve, delay) })
          delay = Math.min(15000, delay * 2)
        }
      }
    }

    function stop() {
      controller?.abort()
      window.clearTimeout(timer)
    }
    function connect() {
      stop()
      if (document.hidden) return
      controller = new AbortController()
      void listen(controller.signal)
    }
    connect()
    document.addEventListener('visibilitychange', connect)
    window.addEventListener('online', connect)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', connect)
      window.removeEventListener('online', connect)
    }
  }, [])
}
