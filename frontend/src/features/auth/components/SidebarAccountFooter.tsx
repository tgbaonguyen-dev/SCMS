export interface SidebarAccountFooterProps {
  fullName: string
  email: string
  isLoggingOut?: boolean
  onChangePassword?: () => void
  onLogout: () => void
}

/**
 * Shared Sidebar Account Footer — pinned at bottom across Member, Receptionist, Coach, Manager portals.
 * Implements UC04 logout directly via an explicit button (no confirmation modal per Appendix E #10).
 */
export function SidebarAccountFooter({
  fullName,
  email,
  isLoggingOut = false,
  onChangePassword,
  onLogout,
}: SidebarAccountFooterProps) {
  return (
    <div className="flex w-full shrink-0 flex-col items-start gap-[10px] border-t border-border-divider pt-[14px]">
      <div className="flex w-full flex-col gap-[2px]">
        <p className="w-full truncate font-sans text-[13px] font-semibold leading-[1.4] text-text-primary">
          {fullName}
        </p>
        <p className="w-full truncate font-sans text-xs font-medium leading-[1.35] text-text-muted">
          {email}
        </p>
      </div>

      <div className="flex w-full flex-col gap-[6px]">
        {onChangePassword && (
          <button
            type="button"
            onClick={onChangePassword}
            className="flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-[4px] border border-border-default bg-bg-elevated px-[10px] py-[8px] font-sans text-xs font-medium text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-[14px] w-[14px] shrink-0 fill-none stroke-current stroke-[1.8]"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16 11V7a4 4 0 1 0-8 0v4m-2 0h12a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a1 1 0 0 1 1-1Z"
              />
            </svg>
            <span>Đổi mật khẩu</span>
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
          className="flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-[8px] rounded-[4px] border border-border-default bg-bg-surface px-[10px] py-[8px] font-sans text-xs font-semibold text-text-primary transition-colors hover:border-brand-orange hover:bg-[rgba(255,122,0,0.12)] hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange disabled:cursor-not-allowed disabled:opacity-60"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-[14px] w-[14px] shrink-0 fill-none stroke-current stroke-[1.8]"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
            />
          </svg>
          <span>{isLoggingOut ? 'Đang đăng xuất...' : 'Đăng xuất'}</span>
        </button>
      </div>
    </div>
  )
}
