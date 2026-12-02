import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Toast, type ToastItem, type ToastVariant } from '@/components/feedback/Toast'

export interface ShowToastInput {
  variant: ToastVariant
  title: string
  description?: string
  durationMs?: number
}

export interface ToastContextValue {
  showToast: (input: ShowToastInput) => void
  dismissToast: (id: string) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)

const DEFAULT_TOAST_DURATION_MS = 4000

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timersRef = useRef<Map<string, number>>(new Map())

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id)
    if (timer !== undefined) {
      window.clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (input: ShowToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const nextToast: ToastItem = {
        id,
        variant: input.variant,
        title: input.title,
        description: input.description,
      }

      setToasts((prev) => [nextToast, ...prev].slice(0, 3))

      const duration = input.durationMs ?? DEFAULT_TOAST_DURATION_MS
      if (duration > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id)
        }, duration)
        timersRef.current.set(id, timer)
      }
    },
    [dismissToast],
  )

  useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-6 top-6 z-50 flex w-[calc(100vw-3rem)] max-w-[440px] flex-col gap-3"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}
