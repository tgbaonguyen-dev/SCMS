export interface SidebarAccountFooterProps {
  fullName: string
  phone: string
  isLoggingOut?: boolean
  onLogout: () => void
}

function formatDisplayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return raw
}

/**
 * Figma Sidebar UserFooter (node 36:30) — shared across Member, Receptionist, Coach, Manager portals.
 * Implements UC04 trigger directly from the account menu footer (no confirmation modal per Appendix E #10).
 */
export function SidebarAccountFooter({
  fullName,
  phone,
  isLoggingOut = false,
  onLogout,
}: SidebarAccountFooterProps) {
  return (
    <div className="flex w-full flex-col items-start gap-[6px] pt-[16px]">
      <div aria-hidden="true" className="h-px w-full bg-border-divider" />
      <p className="w-full truncate font-sans text-[13px] font-medium leading-[1.5] text-text-primary">
        {fullName}
      </p>
      <div className="flex flex-wrap items-center gap-[6px] font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-text-muted">
        <span>{formatDisplayPhone(phone)}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          className="cursor-pointer text-text-muted transition-colors hover:text-brand-orange focus-visible:text-brand-orange focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}
        </button>
      </div>
    </div>
  )
}
