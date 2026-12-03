import { InlineBanner } from '@/components/feedback/InlineBanner'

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
    return (
      <section
        role="status"
        aria-busy="true"
        className="rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[26px] font-sans text-[14px] text-text-secondary backdrop-blur-[8px]"
      >
        Đang tải hồ sơ...
      </section>
    )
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
