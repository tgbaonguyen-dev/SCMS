import { MANAGEMENT_PAGE_SIZE } from '@/features/management/managementQuery'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { NotificationBellDropdown } from '@/components/domain/NotificationBellDropdown'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { Button } from '@/components/ui/Button'
import { PremiumDivider } from '@/components/ui/PremiumDivider'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
import { DEFAULT_MOCK_PERMISSIONS_BY_ROLE } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import { getCurrentUserApi } from '@/features/auth/api/authApi'
import { USER_ROLE, type LogoutReason } from '@/features/auth/types/auth.types'
import {
  getMyNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  type NotificationItemDto,
} from '@/features/notifications/api/notificationsApi'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/useToast'
import { InternalPortalLayout } from '@/layouts/DashboardLayout/InternalPortalLayout'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatDateTimeVn } from '@/utils/date'
import { formatNotificationEventTypeVn } from '@/utils/enumLabels'

export interface NotificationsPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: X01 · Trang danh sách thông báo & đánh dấu đã đọc (dùng chung cho mọi vai trò)
 * Wired directly to GET /api/notifications/me, PATCH /api/notifications/{id}/read, POST /api/notifications/me/read-all.
 */
export function NotificationsPage({ onNavigate, onLoggedOut }: NotificationsPageProps) {
  const { session } = useAuth()
  const { showToast } = useToast()

  const [unreadOnly, setUnreadOnly] = useState(false)
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<NotificationItemDto[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [allTotalCount, setAllTotalCount] = useState<number | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [markingId, setMarkingId] = useState<number | null>(null)
  const [isMarkingAll, setIsMarkingAll] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [fetchedPermissions, setFetchedPermissions] = useState<readonly string[] | null>(null)

  const sessionRole = session?.user.role
  useEffect(() => {
    if (!sessionRole || sessionRole === USER_ROLE.Member) return
    const controller = new AbortController()
    void getCurrentUserApi(controller.signal)
      .then((account) => {
        if (!controller.signal.aborted && Array.isArray(account.permissions)) {
          setFetchedPermissions(account.permissions)
        }
      })
      .catch(() => {
        // fallback to session permissions
      })
    return () => controller.abort()
  }, [sessionRole])

  const syncUnreadBadge = useCallback((nextUnread: number) => {
    window.dispatchEvent(new CustomEvent<number>('scms:notifications-unread', { detail: nextUnread }))
  }, [])

  const loadNotifications = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getMyNotificationsApi({ unreadOnly, page, pageSize: MANAGEMENT_PAGE_SIZE }, signal)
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

  const totalPages = Math.max(1, Math.ceil(totalCount / MANAGEMENT_PAGE_SIZE))

  const pageBody: ReactNode = (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-[20px]"
    >
      {/* Filter & Bulk Action Toolbar */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md">
        <section className="flex flex-wrap items-center justify-between gap-[12px]">
          <div className="flex flex-wrap items-center gap-[8px]" role="tablist" aria-label="Bộ lọc thông báo">
            <button
              type="button"
              role="tab"
              aria-selected={!unreadOnly}
              onClick={() => {
                setUnreadOnly(false)
                setPage(1)
              }}
              className={`cursor-pointer whitespace-nowrap rounded-lg border px-3.5 py-2 font-sans text-[12px] font-semibold transition-colors ${
                !unreadOnly
                  ? 'border-brand-orange bg-brand-orange text-text-inverse'
                  : 'border-white/[0.08] bg-white/[0.03] text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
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
              className={`cursor-pointer whitespace-nowrap rounded-lg border px-3.5 py-2 font-sans text-[12px] font-semibold transition-colors ${
                unreadOnly
                  ? 'border-brand-orange bg-brand-orange text-text-inverse'
                  : 'border-white/[0.08] bg-white/[0.03] text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
          </div>

          <Button
            type="button"
            variant="secondary"
            className="shrink-0 whitespace-nowrap"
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
      </div>

      {errorMsg && (
        <InlineBanner variant="error" title="Không tải được thông báo" description={errorMsg} />
      )}

      {/* Notifications List */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md">
        <section className="flex flex-col">
          {isLoading ? (
            <ListRowsSkeleton rows={5} label="Đang tải thông báo..." />
          ) : items.length === 0 ? (
            <p className="py-[28px] text-center font-sans text-[14px] text-text-secondary">
              {unreadOnly
                ? 'Bạn đã đọc hết tất cả thông báo.'
                : 'Chưa có thông báo nào dành cho tài khoản của bạn.'}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle/60">
              {items.map((item, idx) => (
                <motion.li
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: Math.min(idx, 8) * 0.025,
                    ease: [0.22, 1, 0.36, 1],
                  }}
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
                        <span className="whitespace-nowrap rounded-[3px] bg-bg-elevated px-[6px] py-[1px] font-sans text-[10px] font-medium text-text-muted">
                          {formatNotificationEventTypeVn(item.eventType)}
                        </span>
                      </div>
                      <p className="font-sans text-[13px] leading-[1.5] text-text-secondary">
                        {item.content}
                      </p>
                      <p className="font-sans text-[11px] text-text-muted">
                        {formatDateTimeVn(item.createdAt)}
                        {item.isRead ? ' · Đã đọc' : ' · Chưa đọc'}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-[8px] sm:justify-end">
                    {!item.isRead && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="whitespace-nowrap"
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
                        className="whitespace-nowrap"
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleItemOpen(item)
                        }}
                      >
                        Xem chi tiết
                      </Button>
                    )}
                  </div>
                </motion.li>
              ))}
            </ul>
          )}

          {totalCount > 0 && (
            <div className="mt-[16px] flex items-center justify-end gap-[10px] border-t border-border-subtle/60 pt-[12px]">
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Trang trước
              </Button>
              <span className="whitespace-nowrap font-sans text-[13px] tabular-nums text-text-secondary">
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
      </div>
    </motion.div>
  )

  const role = session?.user.role ?? USER_ROLE.Member

  if (role === USER_ROLE.Member || !session?.user) {
    return (
      <MemberPortalLayout
        activeNav="notifications"
        title="Thông Báo Của Tôi"
        subtitle=""
        onNavigate={onNavigate}
        onLoggedOut={onLoggedOut}
      >
        {pageBody}
      </MemberPortalLayout>
    )
  }

  const staffPermissions =
    fetchedPermissions ??
    (session.user.permissions && session.user.permissions.length > 0
      ? session.user.permissions
      : (DEFAULT_MOCK_PERMISSIONS_BY_ROLE[role] ?? []))

  return (
    <InternalPortalLayout
      role={role}
      user={session.user}
      permissions={staffPermissions}
      path={ROUTES.SHARED.NOTIFICATIONS}
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
      notifications={<NotificationBellDropdown onNavigate={onNavigate} />}
    >
      <div className="mb-4 flex flex-col gap-3.5">
        <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
          Thông Báo Của Tôi
        </h1>
        <PremiumDivider />
      </div>
      {pageBody}
    </InternalPortalLayout>
  )
}
