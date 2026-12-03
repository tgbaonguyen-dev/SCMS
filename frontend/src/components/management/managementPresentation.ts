export const managementCell = 'px-4 py-3 align-middle'
export const managementRow = 'border-t border-border-divider text-text-secondary'
export const managementControl = 'min-h-10 min-w-0 rounded border border-border-subtle bg-bg-surface px-3 py-2 font-sans text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-brand-orange disabled:opacity-60'

export const accountStatuses = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'PENDING_ACTIVATION', label: 'Chưa kích hoạt' },
  { value: 'ACTIVE', label: 'Hoạt động' },
  { value: 'LOCKED', label: 'Đã khóa' },
] as const
