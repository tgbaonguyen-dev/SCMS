import { useCallback, useMemo, type ReactNode } from 'react'
import { Toaster, toast } from 'sonner'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { ToastContext, type ShowToastInput, type ToastContextValue } from './toastContext'

const DEFAULT_TOAST_DURATION_MS = 4200
const ACTION_TOAST_DURATION_MS = 8500

const VARIANT_META = {
  success: {
    iconColor: 'text-[#22c55e]',
    border: 'border-white/[0.12] border-t-[#22c55e]/70',
    progress: 'bg-[#22c55e]',
    Icon: CheckCircle2,
    role: 'status' as const,
  },
  error: {
    iconColor: 'text-[#ef4444]',
    border: 'border-white/[0.12] border-t-[#ef4444]/80',
    progress: 'bg-[#ef4444]',
    Icon: AlertCircle,
    role: 'alert' as const,
  },
  warning: {
    iconColor: 'text-[#f59e0b]',
    border: 'border-white/[0.12] border-t-[#f59e0b]/80',
    progress: 'bg-[#f59e0b]',
    Icon: AlertTriangle,
    role: 'status' as const,
  },
  info: {
    iconColor: 'text-brand-orange',
    border: 'border-white/[0.12] border-t-brand-orange/80',
    progress: 'bg-brand-orange',
    Icon: Info,
    role: 'status' as const,
  },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const dismissToast = useCallback((id: string) => {
    toast.dismiss(id)
  }, [])

  const showToast = useCallback((input: ShowToastInput) => {
    const hasActions = Boolean(
      (input.actionLabel && input.onAction) ||
        (input.secondaryActionLabel && input.onSecondaryAction),
    )
    const duration =
      input.durationMs ?? (hasActions ? ACTION_TOAST_DURATION_MS : DEFAULT_TOAST_DURATION_MS)
    const meta = VARIANT_META[input.variant ?? 'info'] ?? VARIANT_META.info
    const Icon = meta.Icon

    toast.custom(
      (toastId) => (
        <div
          role={meta.role}
          className={`relative flex w-[352px] max-w-[calc(100vw-2rem)] items-start gap-2.5 overflow-hidden rounded-[6px] border bg-[#0c0c0d] px-3.5 py-3 font-sans shadow-[0_16px_40px_-8px_rgba(0,0,0,0.9)] ${meta.border}`}
        >
          <Icon
            className={`mt-[1.5px] size-4 shrink-0 ${meta.iconColor}`}
            strokeWidth={2.2}
            aria-hidden="true"
          />

          <div className="min-w-0 flex-1 pr-1">
            <p className="text-[13px] font-semibold leading-[1.35] text-white">
              {input.title}
            </p>
            {input.description && (
              <p className="mt-0.5 line-clamp-3 text-[12px] leading-[1.45] text-[#9a9a9e]">
                {input.description}
              </p>
            )}
            {hasActions && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {input.actionLabel && input.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.dismiss(toastId)
                      input.onAction?.()
                    }}
                    className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.04em] text-brand-orange transition-opacity hover:opacity-85"
                  >
                    {input.actionLabel} →
                  </button>
                )}
                {input.secondaryActionLabel && input.onSecondaryAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.dismiss(toastId)
                      input.onSecondaryAction?.()
                    }}
                    className="cursor-pointer text-[12px] font-medium text-[#9a9a9e] transition-colors hover:text-white"
                  >
                    {input.secondaryActionLabel}
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => toast.dismiss(toastId)}
            className="-mr-1 -mt-0.5 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[#71717a] transition-colors hover:bg-white/[0.08] hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-brand-orange"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>

          {duration > 0 && Number.isFinite(duration) && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.05]"
            >
              <span
                style={{
                  animation: `kinetra-toast-progress ${duration}ms linear forwards`,
                }}
                className={`block h-full w-full origin-left ${meta.progress}`}
              />
            </span>
          )}
        </div>
      ),
      {
        id: input.id,
        duration: duration <= 0 ? Infinity : duration,
      },
    )
  }, [])

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster
        theme="dark"
        position="bottom-right"
        visibleToasts={4}
        gap={8}
        offset={20}
      />
    </ToastContext.Provider>
  )
}
