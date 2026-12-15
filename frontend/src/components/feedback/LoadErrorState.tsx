import { Button } from '@/components/ui/Button'

export interface LoadErrorStateProps {
  title?: string
  message: string
  onRetry: () => void
  /** A retry is already running: the button is disabled and says so. */
  isRetrying?: boolean
  secondaryActionLabel?: string
  onSecondaryAction?: () => void
  className?: string
}

/**
 * Persistent, recoverable read failure: tells the user the data could not be loaded
 * (never "there is nothing") and offers "Thử lại". Retrying only re-reads.
 */
export function LoadErrorState({
  title = 'Không thể tải dữ liệu',
  message,
  onRetry,
  isRetrying = false,
  secondaryActionLabel,
  onSecondaryAction,
  className = '',
}: LoadErrorStateProps) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-start gap-3 rounded-[4px] border border-status-danger/40 bg-status-danger/10 p-5 ${className}`}
    >
      <div className="flex flex-col gap-1">
        <p className="font-sans text-[15px] font-semibold text-text-primary">{title}</p>
        <p className="font-sans text-[13.5px] leading-[1.55] text-text-secondary">{message}</p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <Button type="button" variant="primary" disabled={isRetrying} onClick={onRetry}>
          {isRetrying ? 'Đang thử lại...' : 'Thử lại'}
        </Button>
        {secondaryActionLabel && onSecondaryAction ? (
          <Button type="button" variant="secondary" onClick={onSecondaryAction}>
            {secondaryActionLabel}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
