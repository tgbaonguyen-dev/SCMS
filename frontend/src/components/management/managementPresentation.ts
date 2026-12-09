export const managementCell = 'px-5 py-3.5 align-middle'
export const managementRow =
  'border-t border-white/[0.06] text-text-secondary transition-colors hover:bg-white/[0.03]'
export const managementControl =
  'min-h-10 min-w-0 rounded-[7px] border border-white/[0.12] bg-[#0b0d12] px-3 py-2 font-sans text-sm text-text-primary placeholder:text-text-muted shadow-[inset_0_1px_2px_rgba(0,0,0,0.45)] transition-[border-color,background-color,box-shadow] duration-150 hover:border-white/[0.24] focus:border-brand-orange focus:bg-[#0e1017] focus-visible:border-brand-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/25 disabled:opacity-60'

export const accountStatuses = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'PENDING_ACTIVATION', label: 'Chưa kích hoạt' },
  { value: 'ACTIVE', label: 'Hoạt động' },
  { value: 'LOCKED', label: 'Đã khóa' },
] as const
