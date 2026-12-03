import type { ReactNode } from 'react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import authPatternBg from '@/assets/images/auth-pattern-bg.png'
import { SidebarAccountFooter } from '@/features/auth/components/SidebarAccountFooter'
import { cn } from '@/utils/cn'

export interface DashboardNavItem {
  id: string
  label: string
  active?: boolean
  onClick?: () => void
}

export interface DashboardNavGroup {
  label: string
  items: DashboardNavItem[]
}

export interface DashboardLayoutProps {
  portalLabel: string
  backgroundImage?: string
  navItems: DashboardNavItem[]
  navGroups?: DashboardNavGroup[]
  topbar?: ReactNode
  userFullName: string
  userEmail: string
  isLoggingOut?: boolean
  onLogout: () => void
  children: ReactNode
}

/**
 * Shared Left-Sidebar Layout (NFR-10, Figma node 36:6 MemberSidebar).
 * Reusable across Member, Receptionist, Coach, and Manager portals.
 */
export function DashboardLayout({
  portalLabel,
  backgroundImage = authPatternBg,
  navItems,
  navGroups,
  topbar,
  userFullName,
  userEmail,
  isLoggingOut = false,
  onLogout,
  children,
}: DashboardLayoutProps) {
  function renderNavItem(item: DashboardNavItem) {
    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        aria-current={item.active ? 'page' : undefined}
        className={cn(
          'flex w-full cursor-pointer items-center gap-[10px] rounded-[4px] px-[12px] py-[10px] text-left font-sans text-[13px] font-medium leading-[1.5] transition-colors',
          item.active
            ? 'bg-bg-elevated text-brand-orange'
            : 'text-text-secondary hover:bg-[#151413] hover:text-text-primary',
        )}
      >
        {item.active && (
          <span aria-hidden="true" className="h-[16px] w-[3px] shrink-0 bg-brand-orange" />
        )}
        <span className="truncate">{item.label}</span>
      </button>
    )
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-bg-sidebar text-text-primary lg:flex-row">
      {/* Subtle geometric backdrop across portal matching Figma opacity-18 */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute inset-0 bg-bg-sidebar" />
        <img src={backgroundImage} alt="" className="h-full w-full object-cover opacity-[0.18]" />
      </div>

      {/* Left Sidebar (240px on desktop) */}
      <aside className="relative z-10 flex w-full shrink-0 flex-col justify-between border-b border-border-sidebar bg-bg-sidebar px-[20px] pb-[24px] pt-[28px] lg:sticky lg:top-0 lg:h-screen lg:w-[240px] lg:border-b-0 lg:border-r">
        <div className="flex w-full flex-col items-start gap-[28px]">
          <div className="flex flex-col items-start gap-[4px]">
            <div className="flex items-center gap-[8px]">
              <img
                src={kinetraBoltIcon}
                alt=""
                width={20}
                height={20}
                className="block shrink-0"
              />
              <span className="font-display text-[22px] font-bold leading-[1.25] text-text-primary">
                Kinetra
              </span>
            </div>
            <p className="font-sans text-[12px] font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
              {portalLabel}
            </p>
          </div>

          <nav aria-label="Điều hướng chính" className="flex w-full flex-col items-start gap-[4px]">
            {navGroups?.map((group) => (
              <div key={group.label} role="group" aria-label={group.label} className="mb-2 w-full">
                {group.items.some((item) => item.label !== group.label) && (
                  <p className="px-3 py-1 text-xs font-semibold text-text-muted">{group.label}</p>
                )}
                {group.items.map(renderNavItem)}
              </div>
            ))}
            {navItems.map(renderNavItem)}
          </nav>
        </div>

        <SidebarAccountFooter
          fullName={userFullName}
          email={userEmail}
          isLoggingOut={isLoggingOut}
          onLogout={onLogout}
        />
      </aside>

      {/* Main Content Area */}
      <main className="relative z-10 min-w-0 flex-1 px-5 py-7 sm:px-8 lg:px-[48px] lg:pb-[48px] lg:pt-[36px]">
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-[28px]">
          {topbar}
          {children}
        </div>
      </main>
    </div>
  )
}
