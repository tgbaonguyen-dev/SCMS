import { useEffect, useState } from 'react'
import { ApiError } from '@/lib/http/httpClient'
import { getSupportTicketDetailApi, mapSupportTicketDtoToUi } from '../api/supportApi'
import type { SupportTicket } from '../types/support.types'

/**
 * Detail and replies of one ticket. Pass null when no thread is open. A new `version` refetches
 * while the loaded thread stays on screen. Nothing is cached after the thread closes, and the
 * caller is remounted per signed-in account.
 */
export function useSupportTicketThread(ticketId: string | null, version: number) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{
    ticketId: string
    request: string
    ticket?: SupportTicket
    error?: string
  } | null>(null)
  const request = `${ticketId}:${version}:${attempt}`

  // Closing the thread drops it, so reopening always reads from the server again.
  if (!ticketId && state) setState(null)

  useEffect(() => {
    if (!ticketId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getSupportTicketDetailApi(ticketId, controller.signal).then(
        (dto) => {
          if (controller.signal.aborted) return
          setState({ ticketId, request, ticket: mapSupportTicketDtoToUi(dto) })
        },
        (error: unknown) => {
          if (controller.signal.aborted) return
          const denied = error instanceof ApiError && (error.status === 403 || error.status === 404)
          setState((previous) => ({
            ticketId,
            request,
            ticket: !denied && previous?.ticketId === ticketId ? previous.ticket : undefined,
            error:
              error instanceof ApiError ? error.message : 'Không thể tải chi tiết phiếu hỗ trợ.',
          }))
        },
      )
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [ticketId, request])

  const current = ticketId && state?.ticketId === ticketId ? state : null
  const isLoading = Boolean(ticketId) && current?.request !== request

  return {
    ticket: current?.ticket,
    error: isLoading ? undefined : current?.error,
    isLoading,
    reload: () => setAttempt((previous) => previous + 1),
  }
}
