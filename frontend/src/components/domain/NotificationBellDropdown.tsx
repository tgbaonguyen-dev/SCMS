import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck } from 'lucide-react'
import { ROUTES } from '@/config/routes'
import {
  getMyNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationItemDto,
} from '@/features/notifications/api/notificationsApi'
import { resolveNotificationTarget } from '@/features/notifications/notificationTarget'
import { useAuth } from '@/hooks/useAuth'
import { formatDateTimeVn } from '@/utils/date'

export interface NotificationBellDropdownProps {
  onNavigate: (path: string) => void
}

/**
 * Interactive notification dropdown for internal portals (Manager, Coach, Receptionist).
 * Clicking the bell opens recent notifications inline instead of navigating away immediately;
 * clicking an item marks it read and opens its target, and the footer opens the full list.
 */
export function NotificationBellDropdown({ onNavigate }: NotificationBellDropdownProps) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotificationItemDto[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const role = useAuth().session?.user.role

  const loadNotifications = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await getMyNotificationsApi({ page: 1, pageSize: 8 }, signal)
      if (!signal?.aborted) {
        setItems(res.items)
        setUnreadCount(res.unreadCount)
      }
    } catch {
      // Silently ignore transient polling failures in the header bell.
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadNotifications(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadNotifications])

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      void loadNotifications(controller.signal)
    }, 0)

    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, loadNotifications])

  const handleItemClick = async (item: NotificationItemDto) => {
    if (!item.isRead) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)))
      setUnreadCount((prev) => Math.max(0, prev - 1))
      try {
        await markNotificationReadApi(item.id)
      } catch {
        // Ignore; state will resync on next open.
      }
    }
    setOpen(false)
    const target = (role && resolveNotificationTarget(item, role)) || ROUTES.SHARED.NOTIFICATIONS
    onNavigate(target)
  }

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })))
    setUnreadCount(0)
    try {
      await markAllNotificationsReadApi()
    } catch {
      // Ignore; resyncs on next open.
    }
  }

  return (
    <div ref={containerRef} className="relative print:hidden">
      <button
        type="button"
        aria-label="Thông báo"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex cursor-pointer items-center gap-[7px] rounded-[6px] border border-white/[0.1] bg-[#14161d]/90 px-[12px] py-[7px] font-sans text-[12px] font-medium text-text-primary backdrop-blur-md transition-colors hover:border-brand-orange/70"
      >
        <span className="relative inline-flex items-center">
          <Bell aria-hidden="true" className="h-[15px] w-[15px]" />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-brand-orange ring-2 ring-[#14161d]"
            />
          )}
        </span>
        <span>Thông báo</span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-brand-orange px-1.5 py-0.5 font-sans text-[10px] font-bold leading-none tabular-nums text-[#09090b]">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Danh sách thông báo gần đây"
          className="absolute right-0 z-50 mt-2 flex w-[min(92vw,390px)] flex-col overflow-hidden rounded-[10px] border border-white/[0.12] bg-[#14161d] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#191c26] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="font-sans text-[15px] font-bold text-text-primary">Thông báo</span>
              {unreadCount > 0 && (
                <span className="rounded-[4px] bg-brand-orange/15 px-1.5 py-0.5 font-sans text-[11px] font-semibold tabular-nums text-brand-orange">
                  {unreadCount} chưa đọc
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="inline-flex cursor-pointer items-center gap-1 font-sans text-[11px] font-semibold text-text-secondary transition-colors hover:text-brand-orange"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đọc tất cả</span>
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto bg-[#12141b] [scrollbar-color:rgba(255,255,255,0.16)_transparent] [scrollbar-width:thin]">
            {loading && items.length === 0 ? (
              <p className="px-4 py-8 text-center font-sans text-[13px] text-text-muted">
                Đang tải thông báo…
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center font-sans text-[13px] text-text-muted">
                Chưa có thông báo nào.
              </p>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleItemClick(item)}
                      className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.04] ${
                        item.isRead ? '' : 'bg-brand-orange/[0.04]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          item.isRead ? 'bg-white/[0.15]' : 'bg-brand-orange'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate font-sans text-[13px] ${
                            item.isRead
                              ? 'font-medium text-text-secondary'
                              : 'font-semibold text-text-primary'
                          }`}
                        >
                          {item.title}
                        </p>
                        {item.content && (
                          <p className="mt-0.5 line-clamp-2 font-sans text-[12px] leading-relaxed text-text-muted">
                            {item.content}
                          </p>
                        )}
                        <p className="mt-1 font-sans text-[11px] tabular-nums text-text-muted/80">
                          {formatDateTimeVn(item.createdAt)}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-white/[0.08] bg-[#161822] p-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onNavigate(ROUTES.SHARED.NOTIFICATIONS)
              }}
              className="w-full cursor-pointer rounded-[6px] py-2 text-center font-sans text-[12px] font-semibold text-brand-orange transition-colors hover:bg-brand-orange/10"
            >
              Xem tất cả thông báo
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
