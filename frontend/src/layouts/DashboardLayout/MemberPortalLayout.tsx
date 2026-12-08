import { useEffect, useRef, useState, type ReactNode } from 'react'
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
import { DashboardLayout, type DashboardNavItem } from './DashboardLayout'

export type MemberNavId =
  | 'home'
  | 'schedule'
  | 'my-classes'
  | 'classes'
  | 'memberships'
  | 'health'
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
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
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

  const navItems: DashboardNavItem[] = [
    {
      id: 'home',
      label: 'Trang chủ',
      active: activeNav === 'home',
      onClick: () => onNavigate(ROUTES.MEMBER.HOME),
    },
    {
      id: 'schedule',
      label: 'Lịch học của tôi',
      active: activeNav === 'schedule',
      onClick: () => onNavigate(ROUTES.MEMBER.SCHEDULE),
    },
    {
      id: 'my-classes',
      label: 'Lớp của tôi',
      active: activeNav === 'my-classes',
      onClick: () => onNavigate(ROUTES.MEMBER.MY_CLASSES),
    },
    {
      id: 'classes',
      label: 'Khám phá & Đăng ký lớp',
      active: activeNav === 'classes',
      onClick: () => onNavigate(ROUTES.PUBLIC.CLASSES),
    },
    {
      id: 'memberships',
      label: 'Gói của tôi',
      active: activeNav === 'memberships',
      onClick: () => onNavigate(ROUTES.MEMBER.MEMBERSHIPS),
    },
    {
      id: 'health',
      label: 'Sức khỏe & Chỉ số',
      active: activeNav === 'health',
      onClick: () => onNavigate(ROUTES.MEMBER.HEALTH),
    },
    {
      id: 'receipts',
      label: 'Biên nhận',
      active: activeNav === 'receipts',
      onClick: () => onNavigate(ROUTES.MEMBER.RECEIPTS),
    },
    {
      id: 'transactions',
      label: 'Lịch sử giao dịch',
      active: activeNav === 'transactions',
      onClick: () => onNavigate(ROUTES.MEMBER.TRANSACTIONS),
    },
    {
      id: 'notifications',
      label: unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo',
      active: activeNav === 'notifications',
      onClick: () => onNavigate(ROUTES.SHARED.NOTIFICATIONS),
    },
    {
      id: 'support',
      label: 'Phiếu hỗ trợ',
      active: activeNav === 'support',
      onClick: () => onNavigate(ROUTES.MEMBER.SUPPORT),
    },
    {
      id: 'profile',
      label: 'Hồ sơ cá nhân',
      active: activeNav === 'profile',
      onClick: () => onNavigate(ROUTES.MEMBER.PROFILE),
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

      {isBellOpen && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-[8px] w-[340px] rounded-[6px] border border-border-strong bg-bg-surface shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-border-default px-[14px] py-[12px]">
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

          <div className="max-h-[300px] divide-y divide-border-default overflow-y-auto">
            {recentNotifications.length === 0 ? (
              <p className="px-[14px] py-[20px] text-center font-sans text-[13px] text-text-muted">
                Chưa có thông báo nào.
              </p>
            ) : (
              recentNotifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMarkItemRead(item)}
                  className={`flex w-full cursor-pointer items-start gap-[10px] px-[14px] py-[12px] text-left transition-colors hover:bg-bg-elevated ${
                    item.isRead ? '' : 'bg-[rgba(255,122,0,0.06)]'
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

          <div className="border-t border-border-default p-[10px]">
            <button
              type="button"
              onClick={() => {
                setIsBellOpen(false)
                onNavigate(ROUTES.SHARED.NOTIFICATIONS)
              }}
              className="w-full cursor-pointer rounded-[4px] bg-bg-elevated py-[8px] font-sans text-[12px] font-semibold uppercase tracking-[0.4px] text-brand-orange transition-colors hover:bg-brand-orange hover:text-text-inverse"
            >
              Xem tất cả thông báo
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <DashboardLayout
      portalLabel="Cổng Học viên"
      navItems={navItems}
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
        unreadNotifications={unreadCount}
        notificationSlot={notificationBellSlot}
        onExploreClassesClick={() => onNavigate(ROUTES.PUBLIC.CLASSES)}
      />

      {children}
    </DashboardLayout>
  )
}
