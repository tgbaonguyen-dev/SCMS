import { useState, type ReactNode } from 'react'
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
  onChangePassword?: () => void
  onLogout: () => void
  children: ReactNode
}

/**
 * Shared Left-Sidebar Layout (NFR-10, Figma node 36:6 MemberSidebar).
 * Reusable across Member, Receptionist, Coach, and Manager portals.
 * Multi-item navGroups are collapsible accordions, nav scrolls independently inside 100vh,
 * and SidebarAccountFooter stays pinned at the bottom.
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
  onChangePassword,
  onLogout,
  children,
}: DashboardLayoutProps) {
  const [userExpandedGroups, setUserExpandedGroups] = useState<Record<string, boolean>>({})

  function isGroupExpanded(group: DashboardNavGroup): boolean {
    if (group.items.length <= 1) return true
    if (userExpandedGroups[group.label] !== undefined) {
      return userExpandedGroups[group.label]
    }
    return group.items.some((item) => item.active)
  }

  function toggleGroup(group: DashboardNavGroup) {
    const nextOpen = !isGroupExpanded(group)
    setUserExpandedGroups((prev) => ({ ...prev, [group.label]: nextOpen }))
  }

  function renderNavItem(item: DashboardNavItem, indented = false) {
    return (
      <button
        key={item.id}
        type="button"
        onClick={item.onClick}
        aria-current={item.active ? 'page' : undefined}
        className={cn(
          'flex w-full cursor-pointer items-center gap-[10px] rounded-[4px] py-[8px] pr-[12px] text-left font-sans text-[13px] font-medium leading-[1.45] transition-colors',
          indented ? 'pl-[18px]' : 'pl-[12px]',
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

      {/* Left Sidebar (240px on desktop, pinned header + scrollable nav + pinned footer) */}
      <aside className="relative z-10 flex w-full shrink-0 flex-col gap-[16px] border-b border-border-sidebar bg-bg-sidebar px-[20px] pb-[20px] pt-[24px] lg:sticky lg:top-0 lg:h-screen lg:w-[248px] lg:overflow-hidden lg:border-b-0 lg:border-r">
        <div className="flex shrink-0 flex-col items-start gap-[4px]">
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

        <nav
          aria-label="Điều hướng chính"
          className="flex min-h-0 w-full flex-1 flex-col items-start gap-[4px] overflow-y-auto pr-[2px]"
        >
          {navGroups?.map((group) => {
            const isCollapsible = group.items.length > 1
            const expanded = isGroupExpanded(group)
            const hasActiveChild = group.items.some((item) => item.active)

            return (
              <div
                key={group.label}
                role="group"
                aria-label={group.label}
                className="mb-[4px] w-full"
              >
                {isCollapsible ? (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleGroup(group)}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-[8px] rounded-[4px] px-[10px] py-[7px] text-left font-sans text-[11px] font-semibold uppercase tracking-[0.5px] transition-colors hover:bg-[#151413]',
                      hasActiveChild ? 'text-brand-orange' : 'text-text-muted hover:text-text-secondary',
                    )}
                  >
                    <span className="flex items-center gap-[6px] truncate">
                      <span>{group.label}</span>
                      <span className="rounded-full bg-bg-elevated px-[6px] py-[1px] text-[10px] font-medium text-text-muted">
                        {group.items.length}
                      </span>
                    </span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className={cn(
                        'h-[14px] w-[14px] shrink-0 fill-none stroke-current stroke-[2] transition-transform',
                        expanded ? 'rotate-90' : '',
                      )}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7 5l5 5-5 5" />
                    </svg>
                  </button>
                ) : (
                  group.items.some((item) => item.label !== group.label) && (
                    <p className="px-[10px] py-[4px] font-sans text-[11px] font-semibold uppercase tracking-[0.5px] text-text-muted">
                      {group.label}
                    </p>
                  )
                )}

                {expanded && (
                  <div className="mt-[2px] flex w-full flex-col gap-[2px]">
                    {group.items.map((item) => renderNavItem(item, isCollapsible))}
                  </div>
                )}
              </div>
            )
          })}
          {navItems.map((item) => renderNavItem(item))}
        </nav>

        <SidebarAccountFooter
          fullName={userFullName}
          email={userEmail}
          isLoggingOut={isLoggingOut}
          onChangePassword={onChangePassword}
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
