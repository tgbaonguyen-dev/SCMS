import { httpRequest } from '@/lib/http/httpClient'
import type { PaginationQuery } from '@/types/api.types'

/* --- Backend DTO Contracts (SCMS.Business.Services.Notifications) --- */

/** Matches NotificationDto */
export interface NotificationItemDto {
  id: number
  eventType: string
  title: string
  content: string
  link?: string | null
  isRead: boolean
  readAt?: string | null
  createdAt: string
}

/** Matches NotificationPagedResponse */
export interface MyNotificationsResponse {
  unreadCount: number
  items: NotificationItemDto[]
  page: number
  pageSize: number
  totalCount: number
}

export interface NotificationsQuery extends PaginationQuery {
  unreadOnly?: boolean
}

/** X01 — GET /api/notifications/me (Authorize) */
export function getMyNotificationsApi(
  query: NotificationsQuery = {},
  signal?: AbortSignal,
): Promise<MyNotificationsResponse> {
  return httpRequest<MyNotificationsResponse>('/api/notifications/me', {
    method: 'GET',
    auth: true,
    query: {
      unreadOnly: query.unreadOnly ?? false,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    },
    signal,
  })
}

/** X01 — PATCH /api/notifications/{id}/read (Authorize) */
export function markNotificationReadApi(
  notificationId: number | string,
  signal?: AbortSignal,
): Promise<void> {
  return httpRequest<void>(
    `/api/notifications/${encodeURIComponent(String(notificationId))}/read`,
    {
      method: 'PATCH',
      auth: true,
      signal,
    },
  )
}

/** X01 — POST /api/notifications/me/read-all (Authorize) */
export function markAllNotificationsReadApi(signal?: AbortSignal): Promise<void> {
  return httpRequest<void>('/api/notifications/me/read-all', {
    method: 'POST',
    auth: true,
    signal,
  })
}
