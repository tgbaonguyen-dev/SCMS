export const managementCell = 'px-3 py-3 align-middle wrap-break-word sm:px-4'
export const managementRow =
  'group/row [&>td]:border-b [&>td]:border-border-divider last:[&>td]:border-b-0 text-text-secondary transition-colors hover:bg-white/[0.03]'
export const managementControl =
  'min-h-10 min-w-0 rounded-lg border border-border-strong bg-bg-surface px-3 py-2 font-sans text-sm text-text-primary placeholder:text-text-muted transition-colors hover:border-text-muted focus-visible:outline-2 focus-visible:outline-brand-orange disabled:opacity-60'

export const accountStatuses = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'PENDING_ACTIVATION', label: 'Chưa kích hoạt' },
  { value: 'ACTIVE', label: 'Hoạt động' },
  { value: 'LOCKED', label: 'Đã khóa' },
] as const
