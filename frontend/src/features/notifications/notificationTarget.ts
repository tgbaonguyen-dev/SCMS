import { ROUTES } from '@/config/routes'
import { USER_ROLE, type UserRole } from '@/features/auth/types/auth.types'
import type { NotificationItemDto } from './api/notificationsApi'

const PORTAL_PREFIX: Record<string, string> = {
  [USER_ROLE.Member]: '/member',
  [USER_ROLE.Coach]: '/coach',
  [USER_ROLE.Receptionist]: '/reception',
  [USER_ROLE.Manager]: '/manager',
}

const TICKET_PAGE: Record<string, string> = {
  [USER_ROLE.Member]: ROUTES.MEMBER.SUPPORT,
  [USER_ROLE.Coach]: ROUTES.COACH.SUPPORT,
  [USER_ROLE.Receptionist]: ROUTES.RECEPTION.SUPPORT,
  [USER_ROLE.Manager]: ROUTES.MANAGER.SUPPORT,
}

// Pages a recipient can open for an event when the server link is missing, points to the
// notification list itself, or belongs to another role's portal.
const FALLBACK_BY_EVENT: Array<[prefix: string, pages: Partial<Record<string, string>>]> = [
  ['TICKET_', TICKET_PAGE],
  ['PAYMENT_', {
    [USER_ROLE.Member]: ROUTES.MEMBER.RECEIPTS,
    [USER_ROLE.Receptionist]: ROUTES.RECEPTION.NEEDS_ACTION,
    [USER_ROLE.Manager]: ROUTES.MANAGER.NEEDS_ACTION,
  }],
  ['MEMBERSHIP_', { [USER_ROLE.Member]: ROUTES.MEMBER.MEMBERSHIPS }],
  ['AI_RECOMMENDATION_', { [USER_ROLE.Coach]: ROUTES.COACH.AI_RECOMMENDATIONS }],
  ['TRAINING_PLAN_', {
    [USER_ROLE.Member]: ROUTES.MEMBER.MY_CLASSES,
    [USER_ROLE.Coach]: ROUTES.COACH.PLANS,
  }],
  ['PROGRESS_NOTE_', { [USER_ROLE.Member]: ROUTES.MEMBER.MY_CLASSES }],
  ['COACH_', { [USER_ROLE.Member]: ROUTES.MEMBER.MY_CLASSES }],
  ['FREE_CLASS_', { [USER_ROLE.Member]: ROUTES.MEMBER.MY_CLASSES }],
  ['REVIEW_', {
    [USER_ROLE.Member]: ROUTES.MEMBER.MY_CLASSES,
    [USER_ROLE.Manager]: ROUTES.MANAGER.REVIEWS,
  }],
  ['LOW_ENROLLMENT', { [USER_ROLE.Manager]: ROUTES.MANAGER.CLASSES }],
  ['CLASS_', {
    [USER_ROLE.Member]: ROUTES.MEMBER.SCHEDULE,
    [USER_ROLE.Coach]: ROUTES.COACH.SESSIONS,
    [USER_ROLE.Manager]: ROUTES.MANAGER.SCHEDULE,
  }],
  ['SESSION_', {
    [USER_ROLE.Member]: ROUTES.MEMBER.SCHEDULE,
    [USER_ROLE.Coach]: ROUTES.COACH.SESSIONS,
    [USER_ROLE.Manager]: ROUTES.MANAGER.SCHEDULE,
  }],
  ['ROOM_', { [USER_ROLE.Manager]: ROUTES.MANAGER.ROOM_CLOSURES }],
  ['HOLIDAY_', { [USER_ROLE.Manager]: ROUTES.MANAGER.HOLIDAY_CLOSURES }],
]

const PORTAL_HOMES = new Set<string>([
  ROUTES.MEMBER.HOME,
  ROUTES.COACH.HOME,
  ROUTES.RECEPTION.HOME,
  ROUTES.MANAGER.HOME,
])

function isInternalPath(link?: string | null): link is string {
  return Boolean(link) && link!.startsWith('/') && !link!.startsWith('//')
}

function fallbackFor(eventType: string, role: UserRole): string | undefined {
  const code = eventType.trim().toUpperCase()
  return FALLBACK_BY_EVENT.find(([prefix]) => code.startsWith(prefix))?.[1][role]
}

/** The ticket code ("HT-12") the notification title names, as a numeric ticket id. */
function ticketIdOf(item: NotificationItemDto): string | undefined {
  if (!item.eventType.toUpperCase().startsWith('TICKET_')) return
  return /\bHT-(\d+)\b/i.exec(item.title)?.[1]
}

/**
 * Where a click on a notification should go for the signed-in role, or undefined when the
 * notification has nowhere useful to open. A server link is used when it belongs to the
 * recipient's own portal; otherwise the page for the event type is used.
 */
export function resolveNotificationTarget(item: NotificationItemDto, role: UserRole): string | undefined {
  const portal = PORTAL_PREFIX[role]
  const link = isInternalPath(item.link) ? item.link : undefined
  const path = link?.split(/[?#]/)[0]
  const ownsLink =
    link !== undefined &&
    path !== ROUTES.SHARED.NOTIFICATIONS &&
    portal !== undefined &&
    (path === portal || path!.startsWith(`${portal}/`))

  let target = ownsLink ? link : fallbackFor(item.eventType, role)
  // The portal home says nothing about the event; the page for the event is better.
  if (ownsLink && PORTAL_HOMES.has(path!)) target = fallbackFor(item.eventType, role) ?? link

  const ticketId = ticketIdOf(item)
  if (target && ticketId && target.split(/[?#]/)[0] === TICKET_PAGE[role]) {
    return `${TICKET_PAGE[role]}?ticket=${ticketId}`
  }
  return target
}

/** The ticket a support page was opened for from a notification, if any. */
export function readTicketParam(): string | undefined {
  const value = new URLSearchParams(window.location.search).get('ticket')
  return value && /^\d+$/.test(value) ? value : undefined
}
