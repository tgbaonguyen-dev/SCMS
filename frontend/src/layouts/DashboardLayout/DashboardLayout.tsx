import { useEffect, useState, type ReactNode } from 'react'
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
 * - Desktop (>= lg): sticky 100vh sidebar with pinned header, scrollable nav, and pinned footer.
 * - Mobile/Tablet (< lg): compact h-14 topbar + slide-over navigation drawer (closes on nav, backdrop, or Escape).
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
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)

  useEffect(() => {
    if (!mobileDrawerOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileDrawerOpen])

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
        onClick={() => {
          setMobileDrawerOpen(false)
          item.onClick?.()
        }}
        aria-current={item.active ? 'page' : undefined}
        className={cn(
          'flex min-h-[36px] w-full cursor-pointer items-center gap-[10px] rounded-[4px] py-[8px] pr-[12px] text-left font-sans text-[13px] font-medium leading-[1.45] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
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

      {/* Compact Mobile/Tablet Topbar (< lg) */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-sidebar bg-bg-sidebar/95 px-4 backdrop-blur-[8px] lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label={mobileDrawerOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileDrawerOpen}
            onClick={() => setMobileDrawerOpen((open) => !open)}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-border-default bg-bg-elevated text-text-primary transition-colors hover:border-brand-orange hover:text-brand-orange focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5 fill-none stroke-current stroke-[2]"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <div className="flex min-w-0 items-center gap-2">
            <img
              src={kinetraBoltIcon}
              alt=""
              width={18}
              height={18}
              className="block shrink-0"
            />
            <span className="font-display text-[18px] font-bold leading-none text-text-primary">
              Kinetra
            </span>
            <span className="truncate border-l border-border-divider pl-2 font-sans text-xs font-semibold text-brand-orange">
              {portalLabel}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileDrawerOpen && (
        <div
          aria-hidden="true"
          data-testid="sidebar-backdrop"
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* Left Sidebar: slide-over drawer on < lg, sticky 100vh rail on lg+ */}
      <aside
        aria-label="Thanh điều hướng cổng"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-screen w-[264px] shrink-0 flex-col gap-[16px] overflow-hidden border-r border-border-sidebar bg-bg-sidebar px-[20px] pb-[20px] pt-[24px] transition-transform duration-200 lg:sticky lg:top-0 lg:z-10 lg:w-[248px] lg:translate-x-0',
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-2">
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
            <p className="font-sans text-xs font-semibold leading-[1.35] tracking-[0.48px] text-brand-orange">
              {portalLabel}
            </p>
          </div>

          <button
            type="button"
            aria-label="Đóng menu điều hướng"
            onClick={() => setMobileDrawerOpen(false)}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-border-default bg-bg-elevated text-text-secondary transition-colors hover:border-brand-orange hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange lg:hidden"
          >
            ✕
          </button>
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
                      'flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-[8px] rounded-[4px] px-[10px] py-[7px] text-left font-sans text-xs font-semibold uppercase tracking-[0.5px] transition-colors hover:bg-[#151413] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                      hasActiveChild ? 'text-brand-orange' : 'text-text-muted hover:text-text-secondary',
                    )}
                  >
                    <span className="flex items-center gap-[6px] truncate">
                      <span>{group.label}</span>
                      <span className="rounded-full bg-bg-elevated px-[6px] py-[1px] text-xs font-medium text-text-muted">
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
                    <p className="px-[10px] py-[4px] font-sans text-xs font-semibold uppercase tracking-[0.5px] text-text-muted">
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
          onChangePassword={
            onChangePassword
              ? () => {
                  setMobileDrawerOpen(false)
                  onChangePassword()
                }
              : undefined
          }
          onLogout={() => {
            setMobileDrawerOpen(false)
            onLogout()
          }}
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
