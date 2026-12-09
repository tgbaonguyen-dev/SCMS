import { InlineBanner } from '@/components/feedback/InlineBanner'
import { DetailPanelSkeleton } from '@/components/ui/Skeleton'

export type ProfileLoadStatus =
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'error'; message: string }

/** M02 states shown instead of the form, so unloaded data can never be saved over a profile. */
export function ProfileLoadState({
  status,
  onRetry,
}: {
  status: ProfileLoadStatus
  onRetry: () => void
}) {
  if (status.kind === 'loading') {
    return <DetailPanelSkeleton sections={2} label="Đang tải hồ sơ..." />
  }

  return status.kind === 'empty' ? (
    <InlineBanner
      variant="info"
      title="Chưa có hồ sơ học viên"
      description="Tài khoản này chưa có dữ liệu hồ sơ. Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ quầy lễ tân."
      actionLabel="Tải lại"
      onAction={onRetry}
    />
  ) : (
    <InlineBanner
      variant="error"
      title="Không tải được hồ sơ"
      description={status.message}
      actionLabel="Thử lại"
      onAction={onRetry}
    />
  )
}
