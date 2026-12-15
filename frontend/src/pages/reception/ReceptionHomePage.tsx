import { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  ReceiptText,
  ScanLine,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { motion } from 'motion/react'
import { StatusDot, type StatusDotTone } from '@/components/domain/StatusDot'
import { AnimatedNumber, AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { PremiumDivider } from '@/components/ui/PremiumDivider'
import { Skeleton } from '@/components/ui/Skeleton'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { hasPermissionCode } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import {
  getNeedsActionQueueApi,
  getReceptionCashSummaryApi,
} from '@/features/payments/api/receptionBillingApi'
import {
  getSupportTicketsApi,
  mapUiCategoryToApiCode,
  type BackendSupportTicketDto,
} from '@/features/support/api/supportApi'
import { TICKET_CATEGORY, TICKET_STATUS } from '@/features/support/types/support.types'
import { useRouteAccess } from '@/hooks/useRouteAccess'
import { formatDateTimeVn } from '@/utils/date'

export interface ReceptionHomePageProps {
  staffName: string
  onNavigate: (path: string, state?: Record<string, string>) => void
}

interface QuickShortcut {
  label: string
  path: string
  icon: LucideIcon
  /** Permission code (or any-of list) the shortcut needs on top of the route rule. */
  permission?: string | readonly string[]
}

const QUICK_SHORTCUTS: readonly QuickShortcut[] = [
  {
    label: 'Đăng ký tài khoản học viên mới',
    path: `${ROUTES.RECEPTION.COUNTER}?register=1`,
    icon: UserPlus,
    permission: 'member.register',
  },
  {
    label: 'Tra cứu, Check-in & Bán gói tại quầy',
    path: ROUTES.RECEPTION.COUNTER,
    icon: ScanLine,
  },
  {
    label: 'Đơn hàng & Biên nhận',
    path: ROUTES.RECEPTION.ORDERS,
    icon: ReceiptText,
  },
  {
    label: 'Cần xử lý / Hoàn tiền',
    path: ROUTES.RECEPTION.NEEDS_ACTION,
    icon: AlertCircle,
  },
  {
    label: 'Chốt quỹ ngày',
    path: ROUTES.RECEPTION.CASH_SUMMARY,
    icon: Wallet,
  },
  {
    label: 'Báo cáo doanh thu & lớp',
    path: ROUTES.RECEPTION.REPORTS,
    icon: BarChart3,
    permission: ['report.revenue', 'report.class'],
  },
]

const KPI_COLUMNS: Record<number, string> = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' }

const CATEGORY_LABELS = new Map<string, string>([
  ...Object.values(TICKET_CATEGORY).map((cat): [string, string] => [mapUiCategoryToApiCode(cat), cat]),
  ['GENERAL', TICKET_CATEGORY.Other],
])

function getTicketStatusMeta(status: string): { label: string; tone: StatusDotTone } {
  const code = status.trim().toUpperCase()
  if (code === 'IN_PROGRESS' || code === 'INPROGRESS') {
    return { label: TICKET_STATUS.InProgress, tone: 'orange' }
  }
  if (code === 'DONE' || code === 'RESOLVED' || code === 'CLOSED') {
    return { label: TICKET_STATUS.Done, tone: 'success' }
  }
  return { label: TICKET_STATUS.New, tone: 'muted' }
}

function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS.get(category.trim().toUpperCase()) ?? TICKET_CATEGORY.Other
}

interface ReceptionTelemetry {
  pendingTicketsCount: number | null
  latestTickets: BackendSupportTicketDto[]
  ticketsUnavailable: boolean
  needsActionCount: number | null
  todayCashVnd: number | null
  todayCashTxCount: number | null
}

const INITIAL_TELEMETRY: ReceptionTelemetry = {
  pendingTicketsCount: null,
  latestTickets: [],
  ticketsUnavailable: false,
  needsActionCount: null,
  todayCashVnd: null,
  todayCashTxCount: null,
}

export function ReceptionHomePage({ staffName, onNavigate }: ReceptionHomePageProps) {
  const [telemetry, setTelemetry] = useState<ReceptionTelemetry>(INITIAL_TELEMETRY)
  const [isLoading, setIsLoading] = useState(true)
  // Each block follows the permission of the page it opens (dynamic RBAC): no shortcut, card or request without it.
  const { permissions, hasPermission } = usePortalPermissionCheck()
  const routeAllowed = useRouteAccess()
  const canTickets = routeAllowed(ROUTES.RECEPTION.SUPPORT)
  const canNeedsAction = routeAllowed(ROUTES.RECEPTION.NEEDS_ACTION)
  const canCash = routeAllowed(ROUTES.RECEPTION.CASH_SUMMARY)
  const canCounter = routeAllowed(ROUTES.RECEPTION.COUNTER)
  const canRegister = hasPermissionCode(permissions, 'member.register') && canCounter
  const shortcuts = QUICK_SHORTCUTS.filter((item) => {
    if (!routeAllowed(item.path)) return false
    if (!item.permission) return true
    return typeof item.permission === 'string'
      ? hasPermissionCode(permissions, item.permission)
      : item.permission.some((code) => hasPermission(code))
  })
  const kpiCount = [canTickets, canNeedsAction, canCash].filter(Boolean).length

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true)
    try {
      const skipped = Promise.reject(new Error('not permitted'))
      skipped.catch(() => undefined)
      const [newTicketsRes, inProgressTicketsRes, needsActionRes, cashSummaryRes] =
        await Promise.allSettled([
          canTickets ? getSupportTicketsApi({ status: 'NEW', page: 1, pageSize: 5 }, signal) : skipped,
          canTickets ? getSupportTicketsApi({ status: 'IN_PROGRESS', page: 1, pageSize: 5 }, signal) : skipped,
          canNeedsAction ? getNeedsActionQueueApi({ page: 1, pageSize: 1 }, signal) : skipped,
          canCash ? getReceptionCashSummaryApi(signal) : skipped,
        ])

      if (signal?.aborted) return

      const hasNewTickets = newTicketsRes.status === 'fulfilled'
      const hasInProgressTickets = inProgressTicketsRes.status === 'fulfilled'
      const ticketsUnavailable = !hasNewTickets && !hasInProgressTickets

      let pendingTicketsCount: number | null = null
      let latestTickets: BackendSupportTicketDto[] = []

      if (!ticketsUnavailable) {
        const newItems = hasNewTickets ? (newTicketsRes.value.items ?? []) : []
        const inProgressItems = hasInProgressTickets ? (inProgressTicketsRes.value.items ?? []) : []
        pendingTicketsCount =
          (hasNewTickets ? (newTicketsRes.value.totalCount ?? newItems.length) : 0) +
          (hasInProgressTickets ? (inProgressTicketsRes.value.totalCount ?? inProgressItems.length) : 0)

        const deduped = new Map<number, BackendSupportTicketDto>()
        for (const item of [...newItems, ...inProgressItems]) {
          deduped.set(item.id, item)
        }
        latestTickets = Array.from(deduped.values())
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 5)
      }

      const needsActionCount =
        needsActionRes.status === 'fulfilled' ? (needsActionRes.value.totalCount ?? 0) : null

      const todayCashVnd =
        cashSummaryRes.status === 'fulfilled' ? cashSummaryRes.value.totalCashVnd : null
      const todayCashTxCount =
        cashSummaryRes.status === 'fulfilled' ? cashSummaryRes.value.transactionCount : null

      setTelemetry({
        pendingTicketsCount,
        latestTickets,
        ticketsUnavailable,
        needsActionCount,
        todayCashVnd,
        todayCashTxCount,
      })
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false)
      }
    }
  }, [canTickets, canNeedsAction, canCash])

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadDashboard(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadDashboard])

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* Header Row */}
      <div className="flex min-w-0 flex-col gap-3.5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 sm:gap-4">
          <h1 className="min-w-0 break-words font-display text-[24px] font-bold leading-tight tracking-[-0.02em] text-text-primary sm:text-[30px]">
            Xin chào, {staffName}
          </h1>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {canRegister && (
              <Button
                type="button"
                variant="secondary"
                className="max-w-full px-4 sm:px-6"
                onClick={() => onNavigate(`${ROUTES.RECEPTION.COUNTER}?register=1`)}
              >
                <UserPlus aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate">Đăng Ký Học Viên Mới</span>
              </Button>
            )}
            {canCounter && (
              <Button
                type="button"
                variant="primary"
                className="max-w-full px-4 sm:px-6"
                onClick={() => onNavigate(ROUTES.RECEPTION.COUNTER)}
              >
                <ScanLine aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span className="truncate">Phục Vụ Tại Quầy</span>
              </Button>
            )}
          </div>
        </div>
        <PremiumDivider />
      </div>

      {/* Unified Hairline Telemetry Strip */}
      {kpiCount > 0 && (
      <motion.section
        aria-label="Chỉ số vận hành tại quầy"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className={`grid grid-cols-1 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md sm:divide-x sm:divide-y-0 ${KPI_COLUMNS[kpiCount]}`}
      >
        {/* KPI 1: Pending Support Tickets */}
        {canTickets && (
          <button
            type="button"
            onClick={() => onNavigate(ROUTES.RECEPTION.SUPPORT)}
            className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2.5 p-5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Phiếu hỗ trợ chờ xử lý
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-orange"
              />
            </div>
            {isLoading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <p className="break-words font-display text-[24px] font-bold leading-none tabular-nums text-text-primary lg:text-[30px]">
                {telemetry.pendingTicketsCount !== null ? (
                  <AnimatedNumber value={telemetry.pendingTicketsCount} />
                ) : (
                  '—'
                )}
              </p>
            )}
            <span className="font-sans text-[12px] text-text-muted">
              Mới tiếp nhận &amp; đang xử lý
            </span>
          </button>
        )}

        {/* KPI 2: Needs Action / Refunds */}
        {canNeedsAction && (
          <button
            type="button"
            onClick={() => onNavigate(ROUTES.RECEPTION.NEEDS_ACTION)}
            className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2.5 p-5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Đơn cần xử lý / hoàn tiền
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-orange"
              />
            </div>
            {isLoading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <p
                className={`break-words font-display text-[24px] font-bold leading-none tabular-nums lg:text-[30px] ${
                  telemetry.needsActionCount && telemetry.needsActionCount > 0
                    ? 'text-brand-orange'
                    : 'text-text-primary'
                }`}
              >
                {telemetry.needsActionCount !== null ? (
                  <AnimatedNumber value={telemetry.needsActionCount} />
                ) : (
                  '—'
                )}
              </p>
            )}
            <span className="font-sans text-[12px] text-text-muted">
              Lệch tiền, trả trùng &amp; chờ hoàn
            </span>
          </button>
        )}

        {/* KPI 3: Cash Collected Today */}
        {canCash && (
          <button
            type="button"
            onClick={() => onNavigate(ROUTES.RECEPTION.CASH_SUMMARY)}
            className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2.5 p-5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[12px] font-medium text-text-muted">
                Thu tiền mặt hôm nay
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-orange"
              />
            </div>
            {isLoading ? (
              <Skeleton className="h-8 w-36 max-w-full" />
            ) : (
              <p className="break-words font-display text-[24px] font-bold leading-none tabular-nums text-emerald-400 lg:text-[30px]">
                {telemetry.todayCashVnd !== null ? (
                  <AnimatedVnd value={telemetry.todayCashVnd} />
                ) : (
                  '—'
                )}
              </p>
            )}
            <span className="font-sans text-[12px] tabular-nums text-text-muted">
              {telemetry.todayCashTxCount !== null
                ? `${telemetry.todayCashTxCount} biên nhận tiền mặt trong ngày`
                : 'Chốt quỹ cuối ca'}
            </span>
          </button>
        )}
      </motion.section>
      )}

      {/* 2-Column Live Operational Workspace */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.26, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
        className={`grid grid-cols-1 gap-5 ${canTickets && shortcuts.length > 0 ? 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]' : ''}`}
      >
        {/* Left: Latest Support Tickets */}
        {canTickets && (
          <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
              <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Phiếu hỗ trợ mới nhất
              </h2>
              <button
                type="button"
                onClick={() => onNavigate(ROUTES.RECEPTION.SUPPORT)}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap font-sans text-[13px] font-medium text-brand-orange transition-colors hover:text-[#ff9433] focus-visible:outline-none focus-visible:underline"
              >
                <span>Xem tất cả</span>
                <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>

            {isLoading ? (
              <div role="status" className="divide-y divide-white/[0.05]">
                <span className="sr-only">Đang tải phiếu hỗ trợ mới nhất...</span>
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <Skeleton className="h-4 w-3/4 max-w-[320px]" />
                      <Skeleton className="h-3 w-48 max-w-full opacity-70" />
                    </div>
                    <Skeleton className="h-4 w-20 shrink-0" />
                  </div>
                ))}
              </div>
            ) : telemetry.ticketsUnavailable ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <p className="font-sans text-[14px] text-text-muted">
                  Không thể tải danh sách phiếu hỗ trợ lúc này.
                </p>
              </div>
            ) : telemetry.latestTickets.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
                <p className="font-display text-[16px] font-semibold text-emerald-400">
                  Không có phiếu hỗ trợ chờ xử lý
                </p>
                <p className="mt-1 font-sans text-[13px] text-text-muted">
                  Tất cả yêu cầu của học viên đã được phản hồi.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {telemetry.latestTickets.map((ticket) => {
                  const statusMeta = getTicketStatusMeta(ticket.status)
                  return (
                    <li key={ticket.id}>
                      <button
                        type="button"
                        onClick={() => onNavigate(ROUTES.RECEPTION.SUPPORT)}
                        className="group flex w-full min-w-0 cursor-pointer flex-col items-start justify-between gap-1.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange sm:flex-row sm:gap-4 sm:px-5"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <StatusDot
                              tone={statusMeta.tone}
                              label={statusMeta.label}
                              textClassName="text-[12px]"
                            />
                            <span className="font-mono text-[12px] text-text-muted">
                              HT-{ticket.id}
                            </span>
                          </div>
                          <p className="truncate font-sans text-[14px] font-medium text-text-primary group-hover:text-white">
                            {ticket.title}
                          </p>
                          <p className="flex flex-wrap items-center gap-x-1.5 font-sans text-[12px] text-text-muted">
                            <span className="truncate text-text-secondary">{ticket.ownerName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{getCategoryLabel(ticket.category)}</span>
                          </p>
                        </div>
                        <span className="shrink-0 whitespace-nowrap pt-0.5 font-mono text-[12px] tabular-nums text-text-muted">
                          {formatDateTimeVn(ticket.createdAt)}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}

        {/* Right: Quick Desk Actions */}
        {shortcuts.length > 0 && (
          <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 backdrop-blur-md">
            <div className="border-b border-white/[0.06] px-5 py-4">
              <h2 className="font-display text-[17px] font-bold tracking-[-0.01em] text-text-primary">
                Tác vụ nhanh tại quầy
              </h2>
            </div>

            <ul className="divide-y divide-white/[0.06]">
              {shortcuts.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.path}>
                    <button
                      type="button"
                      onClick={() => onNavigate(item.path)}
                      className="group flex w-full min-w-0 cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand-orange sm:px-5"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 text-text-muted transition-colors group-hover:text-brand-orange"
                        />
                        <span className="truncate font-sans text-[14px] font-medium text-text-primary group-hover:text-white">
                          {item.label}
                        </span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-orange"
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </motion.div>
    </div>
  )
}
