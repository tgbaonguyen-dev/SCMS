import type { ReactNode } from 'react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import { SidebarAccountFooter } from '@/features/auth/components/SidebarAccountFooter'
import { cn } from '@/utils/cn'

export interface DashboardNavItem {
  id: string
  label: string
  active?: boolean
  onClick?: () => void
}

export interface DashboardLayoutProps {
  portalLabel: string
  navItems: DashboardNavItem[]
  userFullName: string
  userPhone: string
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
  navItems,
  userFullName,
  userPhone,
  isLoggingOut = false,
  onLogout,
  children,
}: DashboardLayoutProps) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-bg-canvas text-text-primary lg:flex-row">
      {/* Left Sidebar (240px on desktop, compact top/bottom bar on mobile) */}
      <aside className="flex w-full shrink-0 flex-col justify-between border-b border-border-sidebar bg-bg-sidebar px-[20px] pb-[24px] pt-[28px] lg:min-h-screen lg:w-[240px] lg:border-b-0 lg:border-r">
        <div className="flex w-full flex-col items-start gap-[28px]">
          {/* Brand + Portal Role */}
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

          {/* Navigation Items */}
          <nav aria-label="Điều hướng chính" className="flex w-full flex-col items-start gap-[4px]">
            {navItems.map((item) => (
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
            ))}
          </nav>
        </div>

        {/* Account Footer with UC04 Logout action */}
        <SidebarAccountFooter
          fullName={userFullName}
          phone={userPhone}
          isLoggingOut={isLoggingOut}
          onLogout={onLogout}
        />
      </aside>

      {/* Main Content Area */}
      <main className="min-w-0 flex-1 px-6 py-8 lg:px-[48px] lg:pb-[40px] lg:pt-[36px]">
        {children}
      </main>
    </div>
  )
}
