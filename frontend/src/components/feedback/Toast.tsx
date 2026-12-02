import { cn } from '@/utils/cn'

export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: string
  variant: ToastVariant
  title: string
  description?: string
}

export interface ToastProps {
  toast: ToastItem
  onDismiss: (id: string) => void
}

/**
 * Shared State Pattern 03 · Toast Notifications (Figma 78:49 — top-right, 4s auto-dismiss)
 */
const TOAST_VARIANT_STYLES: Record<ToastVariant, { border: string; bar: string }> = {
  success: {
    border: 'border-[rgba(56,209,115,0.55)]',
    bar: 'bg-status-success',
  },
  error: {
    border: 'border-[rgba(240,71,71,0.55)]',
    bar: 'bg-status-danger',
  },
  warning: {
    border: 'border-[rgba(245,173,36,0.55)]',
    bar: 'bg-status-warning',
  },
  info: {
    border: 'border-[rgba(71,158,250,0.55)]',
    bar: 'bg-status-info',
  },
}

export function Toast({ toast, onDismiss }: ToastProps) {
  const styles = TOAST_VARIANT_STYLES[toast.variant]

  return (
    <div
      role={toast.variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'pointer-events-auto flex w-full max-w-[440px] items-start gap-[12px] rounded-[4px] border bg-bg-toast py-[14px] pl-[14px] pr-[16px] shadow-xl',
        styles.border,
      )}
    >
      <div aria-hidden="true" className={cn('h-[36px] w-[4px] shrink-0 rounded-[2px]', styles.bar)} />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px] font-sans leading-[1.45]">
        <p className="text-[13px] font-semibold text-text-primary">{toast.title}</p>
        {toast.description && (
          <p className="text-[12px] font-normal text-text-secondary">{toast.description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Đóng thông báo"
        className="shrink-0 cursor-pointer text-[14px] leading-none text-text-muted transition-colors hover:text-text-primary"
      >
        ×
      </button>
    </div>
  )
}
