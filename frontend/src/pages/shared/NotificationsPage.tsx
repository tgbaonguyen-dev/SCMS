import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import { useLogout } from '@/features/auth/hooks/useLogout'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import {
  getMyNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationItemDto,
} from '@/features/notifications/api/notificationsApi'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { DashboardLayout, type DashboardNavItem } from '@/layouts/DashboardLayout/DashboardLayout'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { managerManagementNav } from '@/pages/manager/managerManagementNav'

export interface NotificationsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

function formatVnDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

/**
 * Screen: X01 · Trang danh sách thông báo & đánh dấu đã đọc (dùng chung cho mọi vai trò)
 * Wired directly to GET /api/notifications/me, PATCH /api/notifications/{id}/read, POST /api/notifications/me/read-all.
 */
export function NotificationsPage({ onNavigate, onLoggedOut }: NotificationsPageProps) {
  const { session } = useAuth()
  const { logout, isLoggingOut } = useLogout({ onLoggedOut })
  const { showToast } = useToast()

  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 20

  const [items, setItems] = useState<NotificationItemDto[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [allTotalCount, setAllTotalCount] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [markingId, setMarkingId] = useState<number | null>(null)
  const [isMarkingAll, setIsMarkingAll] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const syncUnreadBadge = useCallback((nextUnread: number) => {
    window.dispatchEvent(new CustomEvent<number>('scms:notifications-unread', { detail: nextUnread }))
  }, [])

  const loadNotifications = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getMyNotificationsApi({ unreadOnly, page, pageSize }, signal)
        if (!signal?.aborted) {
          const nextUnread = res.unreadCount ?? 0
          setItems(res.items ?? [])
          setUnreadCount(nextUnread)
          setTotalCount(res.totalCount ?? 0)
          if (!unreadOnly) {
            setAllTotalCount(res.totalCount ?? 0)
          }
          syncUnreadBadge(nextUnread)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách thông báo.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [syncUnreadBadge, unreadOnly, page],
  )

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

  // Stay in sync when items are marked read from the header notification bell dropdown
  useEffect(() => {
    const handleBellChange = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: number; all?: boolean }>).detail
      if (detail?.all) {
        setUnreadCount(0)
        if (unreadOnly) setTotalCount(0)
        setItems((prev) =>
          unreadOnly
            ? []
            : prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt ?? new Date().toISOString() })),
        )
      } else if (typeof detail?.id === 'number') {
        setUnreadCount((c) => Math.max(0, c - 1))
        if (unreadOnly) setTotalCount((c) => Math.max(0, c - 1))
        setItems((prev) =>
          unreadOnly
            ? prev.filter((n) => n.id !== detail.id)
            : prev.map((n) =>
                n.id === detail.id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n,
              ),
        )
      }
    }
    window.addEventListener('scms:notifications-changed', handleBellChange)
    return () => window.removeEventListener('scms:notifications-changed', handleBellChange)
  }, [unreadOnly])

  const handleMarkRead = async (item: NotificationItemDto) => {
    if (item.isRead) return
    setMarkingId(item.id)
    try {
      await markNotificationReadApi(item.id)
      const nextUnread = Math.max(0, unreadCount - 1)
      setUnreadCount(nextUnread)
      syncUnreadBadge(nextUnread)
      if (unreadOnly) {
        setTotalCount((c) => Math.max(0, c - 1))
      }
      setItems((prev) =>
        unreadOnly
          ? prev.filter((n) => n.id !== item.id)
          : prev.map((n) =>
              n.id === item.id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n,
            ),
      )
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Không thể đánh dấu đã đọc',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setMarkingId(null)
    }
  }

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return
    setIsMarkingAll(true)
    try {
      await markAllNotificationsReadApi()
      setUnreadCount(0)
      syncUnreadBadge(0)
      if (unreadOnly) {
        setTotalCount(0)
      }
      setItems((prev) =>
        unreadOnly
          ? []
          : prev.map((n) => ({
              ...n,
              isRead: true,
              readAt: n.readAt ?? new Date().toISOString(),
            })),
      )
      showToast({
        variant: 'success',
        title: 'Đã đánh dấu tất cả là đã đọc',
        description: 'Toàn bộ thông báo chưa đọc của bạn đã được cập nhật.',
      })
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Không thể đánh dấu tất cả đã đọc',
        description: err instanceof Error ? err.message : 'Vui lòng thử lại.',
      })
    } finally {
      setIsMarkingAll(false)
    }
  }

  const handleItemOpen = async (item: NotificationItemDto) => {
    if (!item.isRead) {
      await handleMarkRead(item)
    }
    if (item.link && item.link.startsWith('/')) {
      onNavigate(item.link)
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const pageBody: ReactNode = (
    <>
      {/* Filter & Bulk Action Toolbar */}
      <section className="flex flex-wrap items-center justify-between gap-[12px] rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[16px] backdrop-blur-[8px]">
        <div className="flex items-center gap-[8px]" role="tablist" aria-label="Bộ lọc thông báo">
          <button
            type="button"
            role="tab"
            aria-selected={!unreadOnly}
            onClick={() => {
              setUnreadOnly(false)
              setPage(1)
            }}
            className={`cursor-pointer rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase transition-colors ${
              !unreadOnly
                ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
            }`}
          >
            Tất cả ({allTotalCount ?? totalCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={unreadOnly}
            onClick={() => {
              setUnreadOnly(true)
              setPage(1)
            }}
            className={`cursor-pointer rounded-[4px] border px-[14px] py-[8px] font-sans text-[12px] font-semibold uppercase transition-colors ${
              unreadOnly
                ? 'border-brand-orange bg-bg-elevated text-brand-orange'
                : 'border-border-subtle bg-bg-elevated text-text-secondary hover:text-text-primary'
            }`}
          >
            Chưa đọc ({unreadCount})
          </button>
        </div>

        <Button
          type="button"
          variant="secondary"
          disabled={unreadCount === 0 || isMarkingAll}
          isLoading={isMarkingAll}
          loadingText="ĐANG CẬP NHẬT..."
          onClick={() => {
            void handleMarkAllRead()
          }}
        >
          ĐÁNH DẤU TẤT CẢ ĐÃ ĐỌC
        </Button>
      </section>

      {errorMsg && (
        <InlineBanner variant="error" title="Không tải được thông báo" description={errorMsg} />
      )}

      {/* Notifications List */}
      <section className="flex flex-col rounded-[4px] border border-[rgba(255,255,255,0.1)] bg-[rgba(24,20,18,0.78)] p-[20px] backdrop-blur-[8px]">
        {isLoading ? (
          <p className="py-[28px] text-center font-sans text-[14px] text-text-secondary">
            Đang tải thông báo...
          </p>
        ) : items.length === 0 ? (
          <p className="py-[28px] text-center font-sans text-[14px] text-text-secondary">
            {unreadOnly
              ? 'Bạn đã đọc hết tất cả thông báo.'
              : 'Chưa có thông báo nào dành cho tài khoản của bạn.'}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle/60">
            {items.map((item) => (
              <li
                key={item.id}
                onClick={() => {
                  void handleItemOpen(item)
                }}
                className={`flex cursor-pointer flex-col justify-between gap-[12px] rounded-[4px] px-[14px] py-[16px] transition-colors sm:flex-row sm:items-center ${
                  item.isRead
                    ? 'hover:bg-white/[0.03]'
                    : 'bg-[rgba(255,122,0,0.08)] hover:bg-[rgba(255,122,0,0.12)]'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-[12px]">
                  <span
                    aria-hidden="true"
                    className={`mt-[7px] h-[8px] w-[8px] shrink-0 rounded-full ${
                      item.isRead ? 'bg-border-strong' : 'bg-brand-orange'
                    }`}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                    <div className="flex flex-wrap items-center gap-[8px]">
                      <span className="font-sans text-[14px] font-semibold text-text-primary">
                        {item.title}
                      </span>
                      <span className="rounded-[3px] bg-bg-elevated px-[6px] py-[1px] font-mono text-[10px] text-text-muted">
                        {item.eventType}
                      </span>
                    </div>
                    <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
                      {item.content}
                    </p>
                    <p className="font-sans text-[11px] text-text-muted">
                      {formatVnDateTime(item.createdAt)}
                      {item.isRead ? ' · Đã đọc' : ' · Chưa đọc'}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-[8px] sm:justify-end">
                  {!item.isRead && (
                    <Button
                      type="button"
                      variant="secondary"
                      isLoading={markingId === item.id}
                      loadingText="Đang lưu..."
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleMarkRead(item)
                      }}
                    >
                      Đánh dấu đã đọc
                    </Button>
                  )}
                  {item.link && item.link.startsWith('/') && (
                    <Button
                      type="button"
                      variant="primary"
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleItemOpen(item)
                      }}
                    >
                      Xem chi tiết
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="mt-[16px] flex items-center justify-end gap-[10px] border-t border-border-subtle/60 pt-[12px]">
            <Button
              type="button"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Trang trước
            </Button>
            <span className="font-sans text-[13px] text-text-secondary">
              Trang {page} / {totalPages}
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Trang sau
            </Button>
          </div>
        )}
      </section>
    </>
  )

  const role = session?.user.role ?? USER_ROLE.Member

  if (role === USER_ROLE.Member) {
    return (
      <MemberPortalLayout
        activeNav="notifications"
        title="THÔNG BÁO CỦA TÔI"
        subtitle="Cập nhật lịch học, thanh toán VietQR, biên nhận, gói thành viên sắp hết hạn và phản hồi hỗ trợ."
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {pageBody}
      </MemberPortalLayout>
    )
  }

  const portalLabel =
    role === USER_ROLE.Manager
      ? 'Cổng Quản lý'
      : role === USER_ROLE.Coach
        ? 'Cổng Huấn luyện viên'
        : 'Cổng Lễ tân'

  const staffNavItems: DashboardNavItem[] = [
    ...(role === USER_ROLE.Manager
      ? managerManagementNav(ROUTES.SHARED.NOTIFICATIONS, onNavigate)
      : [
          {
            id: 'home',
            label: 'Trang chủ',
            onClick: () =>
              onNavigate(role === USER_ROLE.Coach ? ROUTES.COACH.HOME : ROUTES.RECEPTION.HOME),
          },
        ]),
    {
      id: 'notifications',
      label: unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo',
      active: true,
      onClick: () => onNavigate(ROUTES.SHARED.NOTIFICATIONS),
    },
    {
      id: 'password',
      label: 'Đổi mật khẩu',
      onClick: () => onNavigate(ROUTES.AUTH.CHANGE_PASSWORD),
    },
  ]

  return (
    <DashboardLayout
      portalLabel={portalLabel}
      navItems={staffNavItems}
      userFullName={session?.user.fullName ?? portalLabel}
      userEmail={session?.user.email ?? ''}
      isLoggingOut={isLoggingOut}
      onLogout={() => {
        void logout()
      }}
    >
      <div className="mb-[8px] flex flex-col gap-[6px] border-b border-border-divider pb-[20px]">
        <p className="font-sans text-[12px] font-semibold uppercase tracking-[0.6px] text-brand-orange">
          TRUNG TÂM THÔNG BÁO
        </p>
        <h1 className="font-display text-[28px] font-bold uppercase leading-[1.15] text-text-primary sm:text-[34px]">
          THÔNG BÁO CỦA TÔI
        </h1>
        <p className="max-w-[760px] font-sans text-[14px] leading-[1.55] text-text-secondary">
          Cập nhật lịch dạy, lớp học, cảnh báo vận hành và các thông báo hệ thống dành cho bạn.
        </p>
      </div>
      {pageBody}
    </DashboardLayout>
  )
}
