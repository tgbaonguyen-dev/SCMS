
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Ban,
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarOff,
  ChevronRight,
  DoorOpen,
  Dumbbell,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Receipt,
  ScrollText,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Ticket,
  UserCog,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import kinetraBoltIcon from '@/assets/icons/kinetra-bolt.svg'
import { CommandPalette, type CommandPaletteItem } from '@/components/ui/CommandPalette'
import { PortalBackdrop, type PortalBackdropVariant } from '@/components/ui/PortalBackdrop'
import { SidebarAccountFooter } from '@/features/auth/components/SidebarAccountFooter'
import { cn } from '@/utils/cn'

function getGroupIcon(label: string): ReactNode {
  const key = label.toLowerCase()
  const cls = 'h-4 w-4 shrink-0'
  if (key.includes('tổng quan') || key.includes('trang chủ')) {
    return <LayoutDashboard className={cls} aria-hidden="true" />
  }
  if (key.includes('quản trị')) return <Users className={cls} aria-hidden="true" />
  if (key.includes('danh mục') || key.includes('vận hành')) {
    return <Layers className={cls} aria-hidden="true" />
  }
  if (key.includes('đào tạo') || key.includes('huấn luyện')) {
    return <GraduationCap className={cls} aria-hidden="true" />
  }
  if (key.includes('lịch')) return <CalendarDays className={cls} aria-hidden="true" />
  if (key.includes('tài chính') || key.includes('thanh toán') || key.includes('báo cáo')) {
    return <Wallet className={cls} aria-hidden="true" />
  }
  if (key.includes('cá nhân')) return <UserCog className={cls} aria-hidden="true" />
  if (key.includes('hệ thống')) return <Settings2 className={cls} aria-hidden="true" />
  return <LayoutDashboard className={cls} aria-hidden="true" />
}

function getItemIcon(label: string): ReactNode {
  const key = label.toLowerCase()
  const cls = 'h-3.5 w-3.5 shrink-0'
  if (key.includes('tổng quan') || key.includes('trang chủ')) {
    return <LayoutDashboard className={cls} aria-hidden="true" />
  }
  if (key.includes('thành viên') && !key.includes('gói')) return <Users className={cls} aria-hidden="true" />
  if (key.includes('nhân sự') || key.includes('hồ sơ')) return <UserCog className={cls} aria-hidden="true" />
  if (key.includes('phân quyền') || key.includes('điểm danh')) {
    return <ShieldCheck className={cls} aria-hidden="true" />
  }
  if (key.includes('gói') || key.includes('hỗ trợ')) return <Ticket className={cls} aria-hidden="true" />
  if (key.includes('môn học') || key.includes('sức khỏe')) {
    return <Dumbbell className={cls} aria-hidden="true" />
  }
  if (key.includes('phòng tập') || key.includes('quầy')) return <DoorOpen className={cls} aria-hidden="true" />
  if (key.includes('thiết bị')) return <Wrench className={cls} aria-hidden="true" />
  if (key.includes('khóa học') || key.includes('khám phá')) {
    return <BookOpen className={cls} aria-hidden="true" />
  }
  if (key.includes('chặn phòng') || key.includes('cần xử lý')) return <Ban className={cls} aria-hidden="true" />
  if (key.includes('nghỉ lễ')) return <CalendarOff className={cls} aria-hidden="true" />
  if (key.includes('lớp')) return <GraduationCap className={cls} aria-hidden="true" />
  if (key.includes('lịch')) return <CalendarDays className={cls} aria-hidden="true" />
  if (key.includes('đánh giá') || key.includes('gợi ý')) return <Star className={cls} aria-hidden="true" />
  if (key.includes('báo cáo')) return <BarChart3 className={cls} aria-hidden="true" />
  if (key.includes('chốt quỹ')) return <Wallet className={cls} aria-hidden="true" />
  if (key.includes('giao dịch') || key.includes('biên nhận') || key.includes('đơn')) {
    return <Receipt className={cls} aria-hidden="true" />
  }
  if (key.includes('nhật ký') || key.includes('kế hoạch') || key.includes('thông báo')) {
    return <ScrollText className={cls} aria-hidden="true" />
  }
  if (key.includes('cấu hình')) return <SlidersHorizontal className={cls} aria-hidden="true" />
  return null
}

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
 * - Single-accordion sidebar groups: only 1 collapsible group expands at a time to prevent vertical overflow/scrollbars.
 * - Desktop (>= lg): sticky 100vh sidebar with pinned header, ⌘K quick jump, compact nav, and pinned footer.
 * - Mobile/Tablet (< lg): compact h-14 topbar + slide-over navigation drawer (closes on nav, backdrop, or Escape).
 */
function resolveBackdropVariant(portalLabel: string): PortalBackdropVariant {
  const lower = portalLabel.toLowerCase()
  if (lower.includes('huấn luyện')) return 'coach'
  if (lower.includes('lễ tân')) return 'reception'
  if (lower.includes('học viên')) return 'member'
  return 'manager'
}

export function DashboardLayout({
  portalLabel,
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
  const activeGroupLabel = useMemo(() => {
    const match = navGroups?.find(
      (g) => g.items.length > 1 && g.items.some((item) => item.active),
    )
    return match?.label ?? null
  }, [navGroups])

  // Single-accordion state: undefined follows activeGroupLabel; string opens ONLY that group; null closes all.
  const [manualGroup, setManualGroup] = useState<{
    routeKey: string
    label: string | null
  } | null>(null)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [mobileCollapsedGroups, setMobileCollapsedGroups] = useState<Record<string, boolean>>({})
  const [commandOpen, setCommandOpen] = useState(false)

  const closeMobileDrawer = () => {
    setMobileDrawerOpen(false)
    setMobileCollapsedGroups({})
  }

  const currentRouteKey = `${activeGroupLabel ?? ''}:${window.location.pathname}`
  const expandedGroupLabel =
    manualGroup && manualGroup.routeKey === currentRouteKey
      ? manualGroup.label
      : activeGroupLabel

  useEffect(() => {
    if (!mobileDrawerOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileDrawerOpen(false)
        setMobileCollapsedGroups({})
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileDrawerOpen])

  const commandItems = useMemo<CommandPaletteItem[]>(() => {
    const list: CommandPaletteItem[] = []
    if (navGroups) {
      for (const group of navGroups) {
        for (const item of group.items) {
          list.push({
            id: `${group.label}:${item.id}`,
            label: item.label,
            group: group.label,
            active: item.active,
            onSelect: () => {
              closeMobileDrawer()
              item.onClick?.()
            },
          })
        }
      }
    }
    for (const item of navItems) {
      list.push({
        id: `nav:${item.id}`,
        label: item.label,
        group: 'Điều hướng',
        active: item.active,
        onSelect: () => {
          closeMobileDrawer()
          item.onClick?.()
        },
      })
    }
    return list
  }, [navGroups, navItems])

  function isGroupExpanded(group: DashboardNavGroup): boolean {
    if (group.items.length <= 1) return true
    if (mobileDrawerOpen) {
      return !mobileCollapsedGroups[group.label]
    }
    return expandedGroupLabel === group.label
  }

  function toggleGroup(group: DashboardNavGroup) {
    if (mobileDrawerOpen) {
      setMobileCollapsedGroups((prev) => ({
        ...prev,
        [group.label]: !prev[group.label],
      }))
      return
    }
    const isCurrentlyOpen = expandedGroupLabel === group.label
    setManualGroup({
      routeKey: currentRouteKey,
      label: isCurrentlyOpen ? null : group.label,
    })
  }

  function renderNavItem(item: DashboardNavItem, indented = false) {
    const icon = getItemIcon(item.label)
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          closeMobileDrawer()
          item.onClick?.()
        }}
        aria-current={item.active ? 'page' : undefined}
        className={cn(
          'group relative flex min-h-[34px] w-full cursor-pointer items-center gap-[10px] rounded-[5px] py-[6px] pr-[12px] text-left font-sans text-[13px] font-medium leading-[1.35] transition-all duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60 lg:min-h-[36px] lg:py-[7px]',
          indented ? 'pl-[28px]' : 'pl-[12px]',
          item.active
            ? 'border border-brand-orange/25 bg-brand-orange/[0.1] text-brand-orange'
            : 'border border-transparent text-text-secondary hover:bg-white/[0.04] hover:text-text-primary',
        )}
      >
        {item.active && (
          <motion.span
            layoutId="sidebar-active-indicator"
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-[18px] w-[3px] -translate-y-1/2 rounded-r-full bg-brand-orange"
          />
        )}
        {icon && (
          <span
            className={cn(
              'transition-colors',
              item.active ? 'text-brand-orange' : 'text-text-muted group-hover:text-text-secondary',
            )}
          >
            {icon}
          </span>
        )}
        <span className="truncate">{item.label}</span>
      </button>
    )
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col bg-bg-sidebar text-text-primary lg:flex-row">
      {/* Architectural Obsidian Backdrop */}
      <PortalBackdrop variant={resolveBackdropVariant(portalLabel)} />

      {/* Compact Mobile/Tablet Topbar (< lg) */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border-sidebar bg-bg-sidebar/95 px-4 backdrop-blur-[8px] lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label={mobileDrawerOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={mobileDrawerOpen}
            onClick={() => {
              setMobileDrawerOpen((open) => {
                if (open) setMobileCollapsedGroups({})
                return !open
              })
            }}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-border-default bg-bg-elevated text-text-primary transition-colors hover:border-brand-orange hover:text-brand-orange focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/70"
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

        <button
          type="button"
          aria-label="Mở tìm kiếm nhanh"
          onClick={() => setCommandOpen(true)}
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-border-default bg-bg-elevated text-text-secondary transition-colors hover:border-brand-orange hover:text-text-primary"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileDrawerOpen && (
        <div
          aria-hidden="true"
          data-testid="sidebar-backdrop"
          onClick={closeMobileDrawer}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px] lg:hidden"
        />
      )}

      {/* Left Sidebar: slide-over drawer on < lg, sticky 100vh rail on lg+ */}
      <aside
        aria-label="Thanh điều hướng cổng"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-dvh max-h-screen w-[264px] max-w-[calc(100vw-48px)] shrink-0 flex-col gap-[12px] overflow-hidden border-r border-white/[0.08] bg-[#0a0a0d]/95 px-[16px] pb-[16px] pt-[18px] backdrop-blur-xl transition-transform duration-200 lg:sticky lg:top-0 lg:z-10 lg:h-screen lg:w-[252px] lg:max-w-none lg:translate-x-0',
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-2">
          <div className="flex flex-col items-start gap-[2px]">
            <div className="flex items-center gap-[8px]">
              <img
                src={kinetraBoltIcon}
                alt=""
                width={20}
                height={20}
                className="block shrink-0"
              />
              <span className="font-display text-[22px] font-bold leading-[1.2] text-text-primary">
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
            onClick={closeMobileDrawer}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-border-default bg-bg-elevated text-text-secondary transition-colors hover:border-brand-orange hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/70 lg:hidden"
          >
            ✕
          </button>
        </div>

        {/* ⌘K Quick Jump Trigger */}
        <button
          type="button"
          onClick={() => {
            closeMobileDrawer()
            setCommandOpen(true)
          }}
          className="flex h-[34px] shrink-0 cursor-pointer items-center justify-between gap-2 rounded-[5px] border border-white/[0.08] bg-[#111111] px-2.5 font-sans text-[12px] text-text-muted transition-colors hover:border-brand-orange/60 hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/70"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden="true" />
            <span className="truncate">Tìm nhanh...</span>
          </span>
          <kbd className="rounded-[3px] border border-white/[0.1] bg-bg-elevated px-1.5 py-0.5 font-sans text-[10px] font-semibold text-text-secondary">
            Ctrl K
          </kbd>
        </button>

        <nav
          aria-label="Điều hướng chính"
          className="flex min-h-0 w-full flex-1 flex-col items-start gap-[4px] overflow-y-auto pr-[2px]"
        >
          {navGroups?.map((group, groupIdx) => {
            const isCollapsible = group.items.length > 1
            const expanded = isGroupExpanded(group)
            const hasActiveChild = group.items.some((item) => item.active)
            const prevWasSingle = groupIdx > 0 && (navGroups[groupIdx - 1]?.items.length ?? 0) <= 1

            return (
              <div
                key={group.label}
                role="group"
                aria-label={group.label}
                className={cn(
                  'w-full',
                  prevWasSingle && isCollapsible && 'mt-1.5 border-t border-white/[0.06] pt-2.5',
                )}
              >
                {isCollapsible ? (
                  <button
                    type="button"
                    aria-label={`Mục ${group.label}`}
                    aria-expanded={expanded}
                    onClick={() => toggleGroup(group)}
                    className={cn(
                      'flex min-h-[36px] w-full cursor-pointer items-center justify-between gap-[8px] rounded-[5px] px-[10px] py-[7px] text-left font-sans text-[13px] font-semibold transition-colors hover:bg-white/[0.04] focus:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange/60',
                      hasActiveChild
                        ? 'text-brand-orange'
                        : expanded
                          ? 'text-text-primary'
                          : 'text-text-secondary hover:text-text-primary',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-[9px]">
                      <span
                        className={cn(
                          hasActiveChild ? 'text-brand-orange' : 'text-text-muted',
                        )}
                      >
                        {getGroupIcon(group.label)}
                      </span>
                      <span className="truncate">{group.label}</span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className={cn(
                        'h-[14px] w-[14px] shrink-0 text-text-muted transition-transform duration-200',
                        expanded && 'rotate-90 text-text-secondary',
                      )}
                    />
                  </button>
                ) : (
                  group.items.some((item) => item.label !== group.label) && (
                    <p className="px-[10px] py-[4px] font-sans text-[12px] font-semibold text-text-muted">
                      {group.label}
                    </p>
                  )
                )}

                {isCollapsible ? (
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="my-[3px] flex w-full flex-col gap-[2px] px-[1px]">
                          {group.items.map((item) => renderNavItem(item, true))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                ) : (
                  <div className="mt-[1px] flex w-full flex-col gap-[2px]">
                    {group.items.map((item) => renderNavItem(item, false))}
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
                  closeMobileDrawer()
                  onChangePassword()
                }
              : undefined
          }
          onLogout={() => {
            closeMobileDrawer()
            onLogout()
          }}
        />
      </aside>

      {/* Main Content Area (widened to 1360px so data tables breathe without wrapping) */}
      <main className="relative z-10 min-w-0 flex-1 px-5 py-6 sm:px-7 lg:px-[36px] lg:pb-[44px] lg:pt-[30px]">
        <motion.div
          key={window.location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto flex w-full max-w-[1360px] flex-col gap-[24px]"
        >
          {topbar}
          {children}
        </motion.div>
      </main>

      <CommandPalette
        portalLabel={portalLabel}
        items={commandItems}
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onChangePassword={onChangePassword}
        onLogout={onLogout}
      />
    </div>
  )
}
