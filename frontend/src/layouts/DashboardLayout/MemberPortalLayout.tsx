import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MemberPageHeader } from '@/components/domain/MemberPageHeader'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getMyNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationItemDto,
} from '@/features/notifications/api/notificationsApi'
import { useAuth } from '@/hooks/useAuth'
import { DashboardLayout, type DashboardNavGroup } from './DashboardLayout'

export type MemberNavId =
  | 'home'
  | 'schedule'
  | 'my-classes'
  | 'classes'
  | 'memberships'
  | 'health'
  | 'pending-orders'
  | 'receipts'
  | 'transactions'
  | 'notifications'
  | 'support'
  | 'profile'

export interface MemberPortalLayoutProps {
  activeNav: MemberNavId
  title: string
  subtitle: string
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
  children: ReactNode
}

export function MemberPortalLayout({
  activeNav,
  title,
  subtitle,
  onNavigate,
  onLoggedOut,
  children,
}: MemberPortalLayoutProps) {
  const { session, isAuthenticated } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })
  const [unreadCount, setUnreadCount] = useState(0)
  const [recentNotifications, setRecentNotifications] = useState<NotificationItemDto[]>([])
  const [isBellOpen, setIsBellOpen] = useState(false)
  const bellRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!isAuthenticated) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void getMyNotificationsApi({ unreadOnly: false, page: 1, pageSize: 5 }, controller.signal)
        .then((res) => {
          setUnreadCount(res.unreadCount ?? 0)
          setRecentNotifications(res.items ?? [])
        })
        .catch(() => {
          // keep current count if offline or unauthenticated
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [isAuthenticated])

  useEffect(() => {
    const handleUnreadSync = (event: Event) => {
      const detail = (event as CustomEvent<number>).detail
      if (typeof detail === 'number' && Number.isFinite(detail)) {
        setUnreadCount(Math.max(0, detail))
      }
    }
    window.addEventListener('scms:notifications-unread', handleUnreadSync)
    return () => window.removeEventListener('scms:notifications-unread', handleUnreadSync)
  }, [])

  useEffect(() => {
    if (!isBellOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(event.target as Node)) {
        setIsBellOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsBellOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isBellOpen])

  const handleMarkItemRead = (item: NotificationItemDto) => {
    if (!item.isRead) {
      const nextUnread = Math.max(0, unreadCount - 1)
      void markNotificationReadApi(item.id)
        .then(() => {
          setUnreadCount(nextUnread)
          window.dispatchEvent(
            new CustomEvent<number>('scms:notifications-unread', { detail: nextUnread }),
          )
          window.dispatchEvent(
            new CustomEvent<{ id?: number; all?: boolean }>('scms:notifications-changed', {
              detail: { id: item.id },
            }),
          )
          setRecentNotifications((prev) =>
            prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
          )
        })
        .catch(() => {
          // ignore
        })
    }
    setIsBellOpen(false)
    if (item.link && item.link.startsWith('/')) {
      onNavigate(item.link)
    } else {
      onNavigate(ROUTES.SHARED.NOTIFICATIONS)
    }
  }

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return
    void markAllNotificationsReadApi()
      .then(() => {
        setUnreadCount(0)
        window.dispatchEvent(new CustomEvent<number>('scms:notifications-unread', { detail: 0 }))
        window.dispatchEvent(
          new CustomEvent<{ id?: number; all?: boolean }>('scms:notifications-changed', {
            detail: { all: true },
          }),
        )
        setRecentNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
      })
      .catch(() => {
        // ignore
      })
  }

  const navGroups: DashboardNavGroup[] = [
    {
      label: 'Tổng Quan',
      items: [
        {
          id: 'home',
          label: 'Trang Chủ',
          active: activeNav === 'home',
          onClick: () => onNavigate(ROUTES.MEMBER.HOME),
        },
      ],
    },
    {
      label: 'Lịch & Lớp Học',
      items: [
        {
          id: 'schedule',
          label: 'Lịch Học Của Tôi',
          active: activeNav === 'schedule',
          onClick: () => onNavigate(ROUTES.MEMBER.SCHEDULE),
        },
        {
          id: 'my-classes',
          label: 'Lớp Của Tôi',
          active: activeNav === 'my-classes',
          onClick: () => onNavigate(ROUTES.MEMBER.MY_CLASSES),
        },
        {
          id: 'classes',
          label: 'Khám Phá Lớp',
          active: activeNav === 'classes',
          onClick: () => onNavigate(ROUTES.PUBLIC.CLASSES),
        },
      ],
    },
    {
      label: 'Gói & Thanh Toán',
      items: [
        {
          id: 'memberships',
          label: 'Gói Của Tôi',
          active: activeNav === 'memberships',
          onClick: () => onNavigate(ROUTES.MEMBER.MEMBERSHIPS),
        },
        {
          id: 'pending-orders',
          label: 'Đơn Chờ Thanh Toán',
          active: activeNav === 'pending-orders',
          onClick: () => onNavigate(ROUTES.MEMBER.PENDING_ORDERS),
        },
        {
          id: 'receipts',
          label: 'Biên Nhận',
          active: activeNav === 'receipts',
          onClick: () => onNavigate(ROUTES.MEMBER.RECEIPTS),
        },
        {
          id: 'transactions',
          label: 'Lịch Sử Giao Dịch',
          active: activeNav === 'transactions',
          onClick: () => onNavigate(ROUTES.MEMBER.TRANSACTIONS),
        },
      ],
    },
    {
      label: 'Cá Nhân',
      items: [
        {
          id: 'health',
          label: 'Sức Khỏe & Chỉ Số',
          active: activeNav === 'health',
          onClick: () => onNavigate(ROUTES.MEMBER.HEALTH),
        },
        {
          id: 'notifications',
          label: unreadCount > 0 ? `Thông Báo (${unreadCount})` : 'Thông Báo',
          active: activeNav === 'notifications',
          onClick: () => onNavigate(ROUTES.SHARED.NOTIFICATIONS),
        },
        {
          id: 'support',
          label: 'Phiếu Hỗ Trợ',
          active: activeNav === 'support',
          onClick: () => onNavigate(ROUTES.MEMBER.SUPPORT),
        },
        {
          id: 'profile',
          label: 'Hồ Sơ Cá Nhân',
          active: activeNav === 'profile',
          onClick: () => onNavigate(ROUTES.MEMBER.PROFILE),
        },
      ],
    },
  ]

  const notificationBellSlot = (
    <div ref={bellRef} className="relative">
      <button
        type="button"
        aria-expanded={isBellOpen}
        aria-haspopup="menu"
        onClick={() => setIsBellOpen((open) => !open)}
        className="inline-flex cursor-pointer items-center gap-[8px] rounded-[4px] border border-border-subtle bg-[#151413] px-[14px] py-[8px] font-sans text-[13px] font-medium leading-[1.5] text-text-primary transition-colors hover:border-brand-orange"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-[16px] w-[16px] fill-none stroke-current stroke-[1.8]"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0h6Z"
          />
        </svg>
        <span>Thông báo</span>
        {unreadCount > 0 && (
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-brand-orange px-[6px] py-[1px] font-sans text-[11px] font-bold text-text-inverse">
            {unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isBellOpen && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 z-40 mt-[8px] w-[348px] origin-top-right overflow-hidden rounded-[10px] border border-white/[0.12] bg-[#121215]/95 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-[14px] py-[12px]">
              <span className="font-sans text-[12px] font-semibold uppercase tracking-[0.48px] text-text-primary">
                Thông báo ({unreadCount} chưa đọc)
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="cursor-pointer font-sans text-[11px] font-semibold text-brand-orange hover:underline"
                >
                  Đọc tất cả
                </button>
              )}
            </div>

            <div className="max-h-[300px] divide-y divide-white/[0.06] overflow-y-auto p-1">
              {recentNotifications.length === 0 ? (
                <p className="px-[14px] py-[20px] text-center font-sans text-[13px] text-text-muted">
                  Chưa có thông báo nào.
                </p>
              ) : (
                recentNotifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => handleMarkItemRead(item)}
                    className={`flex w-full cursor-pointer items-start gap-[10px] rounded-[7px] px-[12px] py-[10px] text-left transition-colors hover:bg-white/[0.06] ${
                      item.isRead ? '' : 'bg-brand-orange/[0.08]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-[6px] h-[7px] w-[7px] shrink-0 rounded-full ${
                        item.isRead ? 'bg-border-strong' : 'bg-brand-orange'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-sans text-[13px] font-semibold text-text-primary">
                        {item.title}
                      </p>
                      <p className="line-clamp-2 font-sans text-[12px] text-text-secondary">
                        {item.content}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="border-t border-white/[0.08] p-[10px]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsBellOpen(false)
                  onNavigate(ROUTES.SHARED.NOTIFICATIONS)
                }}
                className="w-full cursor-pointer rounded-[6px] bg-white/[0.06] py-[8px] font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-brand-orange transition-colors hover:bg-brand-orange hover:text-text-inverse"
              >
                Xem tất cả thông báo
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return (
    <DashboardLayout
      portalLabel="Cổng Học viên"
      navGroups={navGroups}
      navItems={[]}
      topbar={<div className="flex min-w-0 items-center justify-end">{notificationBellSlot}</div>}
      userFullName={session?.user.fullName ?? 'Học viên Kinetra'}
      userEmail={session?.user.email ?? ''}
      isLoggingOut={isLoggingOut}
      onChangePassword={() => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD)}
      onLogout={() => {
        void logout()
      }}
    >
      <MemberPageHeader
        title={title}
        subtitle={subtitle}
        onExploreClassesClick={
          activeNav === 'home' || activeNav === 'my-classes'
            ? () => onNavigate(ROUTES.PUBLIC.CLASSES)
            : undefined
        }
      />

      {children}
    </DashboardLayout>
  )
}
