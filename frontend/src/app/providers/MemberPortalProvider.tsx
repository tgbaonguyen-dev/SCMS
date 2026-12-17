import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { env } from '@/config/env'
import {
  getMyMembershipsApi,
  membershipLimit,
  formatMembershipDate,
  getPublicMembershipPlansApi,
  isMembershipPurchaseAvailable,
  mapMyMembershipsToHistory,
  mapPlanDtoToUi,
  purchaseMembershipApi,
  todayInVietnamIso,
} from '@/features/membership/api/membershipApi'
import {
  MEMBERSHIP_STATUS,
  type MembershipCheckoutPreview,
  type MembershipHistoryItem,
  type MembershipPlan,
  type MembershipSummary,
} from '@/features/membership/types/membership.types'
import {
  cancelMembershipOrderApi,
  downloadInvoicePdfApi,
  getMyInvoicesApi,
  getMyOrdersApi,
  getOrderDetailApi,
  mapInvoiceDtoToReceiptUi,
  mapOrderDtoToUi,
} from '@/features/payments/api/paymentsApi'
import {
  ORDER_STATUS,
  ORDER_TYPE,
  RECEIPT_STATUS,
  type PaymentOrder,
  type ReceiptRecord,
} from '@/features/payments/types/payment.types'
import {
  cancelEnrollmentApi,
  createEnrollmentApi,
  deriveEnrollmentsFromSessions,
  getMemberDashboardApi,
  getMemberScheduleApi,
  getPublicClassesApi,
  mapPendingOrderDtoToUi,
  mapPublicClassDtoToUi,
  mapScheduleSessionDtoToUi,
  submitCancelledClassChoiceApi,
  type BackendMemberTodoItemDto,
} from '@/features/scheduling/api/schedulingApi'
import type {
  CancelledClassChoiceItem,
  MemberClassSession,
  MemberEnrollment,
  OpenClassItem,
} from '@/features/scheduling/types/scheduling.types'
import {
  createSupportTicketApi,
  mapSupportTicketDtoToUi,
  mapUiCategoryToApiCode,
} from '@/features/support/api/supportApi'
import {
  TICKET_STATUS,
  type CreateSupportTicketInput,
  type SupportTicket,
} from '@/features/support/types/support.types'
import { USER_ROLE, type AuthSession } from '@/features/auth/types/auth.types'
import { reportAccessDenied } from '@/config/portalAccess'
import { useAuth } from '@/hooks/useAuth'
import { ApiError } from '@/lib/http/httpClient'
import { readStoredSession } from '@/lib/http/sessionStorage'
import {
  isCancelledNotice,
  isConfirmedRejection,
  isDifferenceOrder,
  validateChoiceResponse,
  validateDashboard,
  type DashboardSnapshot,
} from '@/features/scheduling/utils/choiceContract'
import {
  listChoiceLedger,
  readChoiceLedger,
  removeChoiceLedger,
  writeChoiceLedger,
} from '@/features/scheduling/utils/choiceLedger'
import {
  createInitialMembershipHistory,
  createInitialOrders,
  INITIAL_CANCELLED_CHOICES,
  INITIAL_ENROLLMENTS,
  INITIAL_MEMBERSHIP_PLANS,
  INITIAL_OPEN_CLASSES,
  INITIAL_RECEIPTS,
  INITIAL_SESSIONS,
  INITIAL_TICKETS,
  MEMBERSHIP_CAP_DAYS,
  ORDER_TTL_MS,
} from '@/lib/mock/memberPortalSeed'
import { addDaysIso, diffDaysFromToday, todayIso } from '@/utils/date'
import { toLoadFailure } from '@/utils/loadError'
import {
  MemberPortalContext,
  type ActionResult,
  type CancelledChoiceOutcome,
  type ChoiceReconciliation,
  type MemberPortalContextValue,
  type PortalReadStatus,
  type PortalReadStatuses,
} from './memberPortalContext'

/** Identifies one sign-in; token rotation keeps it, a new login replaces it. */
function signInKeyOf(session: AuthSession | null): string | undefined {
  return session ? (session.signInId ?? String(session.user.id)) : undefined
}

/** Requests are sent with the stored token, so the stored sign-in decides whose data comes back. */
function isStoredSignIn(key: string | undefined): boolean {
  return signInKeyOf(readStoredSession()) === key
}

/** The ledger is scoped by account (not by sign-in), so logging out and in again does not lift an unresolved lock. */
function accountIdOf(session: AuthSession | null): string | undefined {
  return session ? String(session.user.id) : undefined
}

/**
 * Applies an authoritative, complete dashboard to the unresolved choices of one account.
 * A notice that no longer awaits a choice settles its entry. A transfer whose target class has exactly one pending
 * difference order is marked as observed; once that order is gone the entry settles. Absence of an order alone settles nothing.
 */
function settleChoiceLedger(accountId: string, snapshot: DashboardSnapshot): void {
  const awaiting = new Set(snapshot.todoItems.filter(isCancelledNotice).map((todo) => String(todo.referenceId)))
  const differenceOrders = snapshot.pendingOrders.filter(isDifferenceOrder)
  for (const [noticeId, entry] of Object.entries(listChoiceLedger(accountId))) {
    if (!awaiting.has(noticeId)) {
      removeChoiceLedger(accountId, noticeId)
    } else if (entry.state === 'order-observed') {
      if (differenceOrders.length === 0) removeChoiceLedger(accountId, noticeId)
    } else if (entry.choice === 'TRANSFER' && entry.targetClassName) {
      const matches = differenceOrders.filter((order) => order.targetName === entry.targetClassName)
      if (matches.length === 1) writeChoiceLedger(accountId, noticeId, { ...entry, state: 'order-observed' })
    }
  }
}

/** Only route background MemberPortal 403s to X02 while viewing a Member portal route. */
function isOnMemberPortalPath(): boolean {
  if (typeof window === 'undefined') return false
  const p = window.location.pathname
  return p === '/member' || p.startsWith('/member/')
}

function computeMembershipSummary(history: MembershipHistoryItem[], capDays: number): MembershipSummary {
  // Backend dates: a period includes its end date and is counted on the Vietnam calendar.
  const today = env.useMockApi ? '' : todayInVietnamIso()
  const daysThrough = (endIso: string) =>
    env.useMockApi
      ? diffDaysFromToday(endIso)
      : Math.round((Date.parse(endIso) - Date.parse(today)) / 86_400_000) + 1
  // A period that has ended is ignored even if its stored status was not updated yet.
  const current = env.useMockApi
    ? history
    : history.filter((item) => (item.endDateIso ?? '') >= today)

  const active = current.find((item) => item.status === MEMBERSHIP_STATUS.Active)
  const futurePeriods = [...current]
    .filter((item) => item.status === MEMBERSHIP_STATUS.Upcoming)
    .sort((a, b) => (a.startDateIso ?? '').localeCompare(b.startDateIso ?? ''))
  const upcoming = futurePeriods[0]

  let chainEndIso = active?.endDateIso ?? null
  for (const period of futurePeriods) {
    if (!period.startDateIso || !period.endDateIso) break
    if (chainEndIso && period.startDateIso > addDaysIso(chainEndIso, 1)) break
    if (!chainEndIso || period.endDateIso > chainEndIso) chainEndIso = period.endDateIso
  }
  const remainingDays = chainEndIso ? daysThrough(chainEndIso) : 0
  const maxAdditionalDays = Math.max(0, capDays - remainingDays)

  return {
    activePlanName: active?.title ?? null,
    activeStartDateIso: active?.startDateIso ?? null,
    activeEndDateIso: active?.endDateIso ?? null,
    remainingDays: active ? remainingDays : 0,
    upcomingPlanName: upcoming?.title ?? null,
    upcomingStartDateIso: upcoming?.startDateIso ?? null,
    upcomingEndDateIso: upcoming?.endDateIso ?? null,
    chainEndDateIso: chainEndIso,
    maxAdditionalDays,
    capDays,
  }
}

function hasTimeOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return fallback
}

// Initial values of everything that belongs to one sign-in (demo data only in mock modes).
const initialMembershipHistory = () => (env.useMockApi ? createInitialMembershipHistory() : [])
const initialEnrollments = () => (env.useMockApi ? INITIAL_ENROLLMENTS : [])
const initialSessions = () => (env.useMockApi ? INITIAL_SESSIONS : [])
const initialCancelledChoices = () => (env.useMockApi ? INITIAL_CANCELLED_CHOICES : [])
const initialOrders = () => (env.useMockApi ? createInitialOrders() : [])
const initialReceipts = () => (env.useMockApi ? INITIAL_RECEIPTS : [])
const initialTickets = () => (env.useMockApi ? INITIAL_TICKETS : [])

/** Result of an action whose answer arrived after another sign-in took over. */
const SIGN_IN_CHANGED = { ok: false, error: 'Phiên đăng nhập đã thay đổi.', signInChanged: true } as const

const initialReadStatuses = (): PortalReadStatuses => {
  const status: PortalReadStatus = env.useMockApi ? 'ready' : 'loading'
  return { classes: status, schedule: status, dashboard: status, orders: status, receipts: status }
}

/** Whole days until a server deadline, rounded up; null when there is no usable deadline. */
function daysUntilDeadline(deadlineIso?: string | null): number | null {
  if (!deadlineIso) return null
  const deadlineMs = Date.parse(deadlineIso)
  if (Number.isNaN(deadlineMs)) return null
  return Math.max(0, Math.ceil((deadlineMs - Date.now()) / 86_400_000))
}

export function MemberPortalProvider({ children }: { children: ReactNode }) {
  const { session, isAuthenticated } = useAuth()
  const [plans, setPlans] = useState<MembershipPlan[]>(() =>
    env.useMockApi ? INITIAL_MEMBERSHIP_PLANS : [],
  )
  const [capDays, setCapDays] = useState(MEMBERSHIP_CAP_DAYS)
  const [storedHistory, setMembershipHistory] = useState<MembershipHistoryItem[]>(initialMembershipHistory)
  const [plansStatus, setPlansStatus] = useState<PortalReadStatus>(
    env.useMockApi ? 'ready' : 'loading',
  )
  // Membership data is tagged with its owner so it is never shown to another account.
  const [membershipsRead, setMembershipsRead] = useState<{
    ownerId?: string
    status: PortalReadStatus
  }>({ status: 'loading' })
  const plansRequest = useRef(0)
  const membershipsRequest = useRef(0)
  const portalLoad = useRef(0)
  // Enrolments with a cancel request in flight or already cancelled by the server in this session: never submitted twice.
  const cancelRequested = useRef(new Set<string>())
  const scheduleReadOk = useRef(true)
  // Cancelled-class choices, keyed by sign-in and notice. One choice per notice at a time (refund and transfer share the
  // entry), and an accepted refund or free transfer is never submitted again, even if the reload that follows fails.
  const choiceRequests = useRef(new Map<string, 'pending' | 'accepted' | 'unknown'>())
  const loadedHistoryOwner = useRef<string | undefined>(undefined)
  const memberId = session?.user.role === USER_ROLE.Member ? session.user.id : undefined
  const signInKey = signInKeyOf(session)
  const ownsMemberships = env.useMockApi || membershipsRead.ownerId === signInKey
  const membershipHistory = useMemo(
    () => (ownsMemberships ? storedHistory : []),
    [ownsMemberships, storedHistory],
  )
  const membershipsStatus: PortalReadStatus = env.useMockApi
    ? 'ready'
    : ownsMemberships
      ? membershipsRead.status
      : 'loading'
  const [openClasses, setOpenClasses] = useState<OpenClassItem[]>(() =>
    env.useMockApi ? INITIAL_OPEN_CLASSES : [],
  )
  const [enrollments, setEnrollments] = useState<MemberEnrollment[]>(initialEnrollments)
  const [sessions, setSessions] = useState<MemberClassSession[]>(initialSessions)
  const [cancelledChoices, setCancelledChoices] = useState<CancelledClassChoiceItem[]>(initialCancelledChoices)
  const [todoItems, setTodoItems] = useState<BackendMemberTodoItemDto[]>([])
  const [orders, setOrders] = useState<PaymentOrder[]>(initialOrders)
  const [pendingDifferenceOrders, setPendingDifferenceOrders] = useState<PaymentOrder[]>([])
  // Bumped whenever the durable ledger of unresolved choices changes, so every reader re-reads it.
  const [ledgerVersion, setLedgerVersion] = useState(0)
  const accountId = accountIdOf(session)
  // ledgerVersion only signals that the external store changed.
  const unresolvedChoices = useMemo(() => (accountId && ledgerVersion >= 0 ? listChoiceLedger(accountId) : {}), [accountId, ledgerVersion])
  const ordersRef = useRef<PaymentOrder[]>(orders)
  useEffect(() => {
    ordersRef.current = orders
  }, [orders])
  const [receipts, setReceipts] = useState<ReceiptRecord[]>(initialReceipts)
  const [tickets, setTickets] = useState<SupportTicket[]>(initialTickets)
  const [isLoadingPortalData, setIsLoadingPortalData] = useState(false)
  const [portalDataError, setPortalDataError] = useState<string | null>(null)
  const [scheduleStatus, setScheduleStatus] = useState<PortalReadStatus>('loading')
  const [portalReadStatus, setPortalReadStatus] = useState<PortalReadStatuses>(initialReadStatuses)
  const [orderSeq, setOrderSeq] = useState(852)
  const [ticketSeq, setTicketSeq] = useState(189)

  // Reset during render, so no frame shows the previous sign-in's data. Public catalog
  // data (plans, open classes) is kept.
  const [privateOwner, setPrivateOwner] = useState(signInKey)
  if (privateOwner !== signInKey) {
    setPrivateOwner(signInKey)
    setCapDays(MEMBERSHIP_CAP_DAYS)
    setMembershipHistory(initialMembershipHistory())
    setMembershipsRead({ status: 'loading' })
    setEnrollments(initialEnrollments())
    setSessions(initialSessions())
    setCancelledChoices(initialCancelledChoices())
    setTodoItems([])
    setOrders(initialOrders())
    setPendingDifferenceOrders([])
    setReceipts(initialReceipts())
    setTickets(initialTickets())
    setIsLoadingPortalData(false)
    setPortalDataError(null)
    setScheduleStatus('loading')
    setPortalReadStatus(initialReadStatuses())
  }

  // A refresh keeps ready data on screen; after a failure it shows loading again.
  const reloadPlans = useCallback(async () => {
    if (env.useMockApi) return
    const request = ++plansRequest.current
    setPlansStatus((previous) => (previous === 'ready' ? 'ready' : 'loading'))
    try {
      const result = await getPublicMembershipPlansApi()
      if (request !== plansRequest.current) return
      setPlans(result.map(mapPlanDtoToUi))
      setPlansStatus('ready')
    } catch {
      if (request === plansRequest.current) setPlansStatus('error')
    }
  }, [])

  const reloadMemberships = useCallback(async () => {
    // A callback left over from an earlier sign-in must not read with the current token.
    if (env.useMockApi || !memberId || !isStoredSignIn(signInKey)) return
    const request = ++membershipsRequest.current
    setMembershipsRead((previous) => ({
      ownerId: previous.ownerId,
      status: previous.status === 'ready' ? 'ready' : 'loading',
    }))
    try {
      const result = await getMyMembershipsApi()
      if (request !== membershipsRequest.current || !isStoredSignIn(signInKey)) return
      setCapDays(membershipLimit(result.maxRemainingDays))
      setMembershipHistory(mapMyMembershipsToHistory(result))
      loadedHistoryOwner.current = signInKey
      setMembershipsRead({ ownerId: signInKey, status: 'ready' })
    } catch (error) {
      if (request !== membershipsRequest.current || !isStoredSignIn(signInKey)) return
      if (isOnMemberPortalPath() && reportAccessDenied(error)) return
      // Drop another account's rows before taking ownership of the failed read.
      if (loadedHistoryOwner.current !== signInKey) setMembershipHistory([])
      setMembershipsRead({ ownerId: signInKey, status: 'error' })
    }
  }, [memberId, signInKey])

  // Resolves true when every read this load ran succeeded (or a newer load took over), false when one failed. Data of
  // reads that did succeed stays on screen; a failed read keeps its earlier data and reports 'error' instead of "empty".
  const loadPortalData = useCallback(async (): Promise<boolean> => {
    const initiator = signInKeyOf(session)
    if (env.useMockApi || !isStoredSignIn(initiator)) return true

    // Only the newest load of the stored sign-in may write data, an error or the loading flag.
    const load = ++portalLoad.current
    const isCurrent = () => load === portalLoad.current && isStoredSignIn(initiator)

    scheduleReadOk.current = false
    const nextStatus: Partial<PortalReadStatuses> = {}
    const failures: unknown[] = []
    const note = (key: keyof PortalReadStatuses, result: PromiseSettledResult<unknown>) => {
      if (result.status === 'fulfilled') {
        nextStatus[key] = 'ready'
      } else {
        nextStatus[key] = 'error'
        failures.push(result.reason)
      }
    }
    const commitStatuses = () => {
      setPortalReadStatus((previous) => ({ ...previous, ...nextStatus }))
      if (failures.length > 0) setPortalDataError(toLoadFailure(failures[0]).message)
    }
    setIsLoadingPortalData(true)
    setPortalDataError(null)

    try {
      const [, classesRes] = await Promise.allSettled([
        reloadPlans(),
        getPublicClassesApi({ page: 1, pageSize: 50 }),
      ])

      if (!isCurrent()) return true
      if (classesRes.status === 'fulfilled') {
        setOpenClasses(classesRes.value.items.map(mapPublicClassDtoToUi))
      }
      note('classes', classesRes)

      if (!isAuthenticated || session?.user.role !== USER_ROLE.Member) {
        // Nothing member-specific is read for a visitor or a staff account.
        nextStatus.schedule = nextStatus.dashboard = nextStatus.orders = nextStatus.receipts = 'ready'
        commitStatuses()
        return failures.length === 0
      }

      const [, scheduleRes, dashboardSettled] = await Promise.allSettled([
        reloadMemberships(),
        getMemberScheduleApi(),
        getMemberDashboardApi(),
      ])
      // A 200 whose body lacks todoItems or pendingOrders is an incomplete read, not an empty dashboard: it must not close a notice.
      const dashboardSnapshot = dashboardSettled.status === 'fulfilled' ? validateDashboard(dashboardSettled.value) : null
      const dashboardRes: typeof dashboardSettled =
        dashboardSettled.status === 'fulfilled' && !dashboardSnapshot
          ? { status: 'rejected', reason: new Error('Máy chủ trả về dữ liệu tổng quan chưa đầy đủ.') }
          : dashboardSettled

      if (!isCurrent()) return true
      if (
        isOnMemberPortalPath() &&
        scheduleRes.status === 'rejected' &&
        reportAccessDenied(scheduleRes.reason)
      ) {
        return true
      }
      if (
        isOnMemberPortalPath() &&
        dashboardRes.status === 'rejected' &&
        reportAccessDenied(dashboardRes.reason)
      ) {
        return true
      }
      scheduleReadOk.current = scheduleRes.status === 'fulfilled'
      setScheduleStatus(scheduleRes.status === 'fulfilled' ? 'ready' : 'error')
      note('schedule', scheduleRes)
      note('dashboard', dashboardRes)
      if (scheduleRes.status === 'fulfilled') {
        const rawSessions = scheduleRes.value.sessions ?? []
        const totalByClass = new Map<number, number>()
        for (const s of rawSessions) {
          totalByClass.set(s.classId, Math.max(totalByClass.get(s.classId) ?? 0, s.seqNo))
        }
        setSessions(rawSessions.map((s) => mapScheduleSessionDtoToUi(s, totalByClass)))
        setEnrollments(deriveEnrollmentsFromSessions(rawSessions))

        const realPendingOrders = (scheduleRes.value.pendingOrders ?? []).map(
          mapPendingOrderDtoToUi,
        )
        setOrders((prev) => {
          const realIds = new Set(realPendingOrders.map((o) => o.id))
          return [...realPendingOrders, ...prev.filter((o) => !realIds.has(o.id) && o.status !== ORDER_STATUS.Pending)]
        })
      }
      if (dashboardRes.status === 'fulfilled' && dashboardSnapshot) {
        const ledgerOwner = accountIdOf(session)
        if (ledgerOwner) {
          settleChoiceLedger(ledgerOwner, dashboardSnapshot)
          setLedgerVersion((version) => version + 1)
        }
        const rawTodos = dashboardSnapshot.todoItems
        setTodoItems(rawTodos)
        const cancelledTodos = rawTodos.filter((item) =>
          item.type.toUpperCase().includes('CANCELLED'),
        )
        // Every value comes from MemberTodoItemDto; a field the server left out stays unknown instead of being invented.
        setCancelledChoices(
          cancelledTodos.map((todo) => ({
            id: String(todo.referenceId),
            className: todo.className ?? 'Lớp đã bị hủy',
            sportName: todo.sportName ?? '',
            courseName: '',
            paidAmountVnd: todo.paidAmountVnd ?? null,
            daysLeftToChoose: daysUntilDeadline(todo.deadline),
            choiceDeadlineIso: todo.deadline ?? undefined,
            cancelledReason:
              todo.cancelledReason?.trim() ||
              'Trung tâm đã hủy lớp này. Vui lòng chọn chuyển lớp hoặc hoàn tiền.',
            status: 'PendingChoice',
          })),
        )
        // Authoritative pending difference orders (the same read that lists the notices). The DTO carries no source enrolment.
        setPendingDifferenceOrders(
          dashboardSnapshot.pendingOrders.filter(isDifferenceOrder).map(mapPendingOrderDtoToUi),
        )
        if (scheduleRes.status !== 'fulfilled' && dashboardSnapshot.pendingOrders.length) {
          setOrders(dashboardSnapshot.pendingOrders.map(mapPendingOrderDtoToUi))
        }
      }

      // Temporary mock exception: /api/orders/* and /api/invoices/* are not yet merged on dev
      if (env.useMockPayments) {
        nextStatus.orders = nextStatus.receipts = 'ready'
      } else {
        const [ordersRes, invoicesRes] = await Promise.allSettled([
          getMyOrdersApi({ page: 1, pageSize: 50 }),
          getMyInvoicesApi({ page: 1, pageSize: 50 }),
        ])
        if (!isCurrent()) return true
        if (
          isOnMemberPortalPath() &&
          ordersRes.status === 'rejected' &&
          reportAccessDenied(ordersRes.reason)
        ) {
          return true
        }
        if (
          isOnMemberPortalPath() &&
          invoicesRes.status === 'rejected' &&
          reportAccessDenied(invoicesRes.reason)
        ) {
          return true
        }
        note('orders', ordersRes)
        note('receipts', invoicesRes)
        if (ordersRes.status === 'fulfilled') {
          // The billing list omits the enrollment ID required to cancel from the schedule.
          const pending = scheduleRes.status === 'fulfilled'
            ? scheduleRes.value.pendingOrders
            : dashboardSnapshot?.pendingOrders
          const pendingById = new Map((pending ?? []).map((order) => [String(order.orderId), order]))
          setOrders(ordersRes.value.items.map((dto) => {
            const order = mapOrderDtoToUi(dto)
            const detail = pendingById.get(order.id)
            if (!detail || order.status !== ORDER_STATUS.Pending) return order
            return {
              ...order,
              enrollmentId: detail.enrollmentId?.toString(),
              itemName: detail.targetName || order.itemName,
            }
          }))
        }
        if (invoicesRes.status === 'fulfilled') {
          setReceipts(invoicesRes.value.items.map(mapInvoiceDtoToReceiptUi))
        }
      }
      commitStatuses()
      return failures.length === 0
    } catch (error) {
      if (!isCurrent()) return true
      if (isOnMemberPortalPath() && reportAccessDenied(error)) return true
      scheduleReadOk.current = false
      setScheduleStatus('error')
      failures.push(error)
      // An unexpected failure leaves every read that did not finish marked as failed, never as empty or loading.
      for (const key of ['classes', 'schedule', 'dashboard', 'orders', 'receipts'] as const) {
        nextStatus[key] ??= 'error'
      }
      commitStatuses()
      return false
    } finally {
      if (isCurrent()) setIsLoadingPortalData(false)
    }
  }, [isAuthenticated, session, reloadPlans, reloadMemberships])

  const refreshPortalData = useCallback(async () => {
    await loadPortalData()
  }, [loadPortalData])

  useEffect(() => {
    if (env.useMockApi) return
    const timer = window.setTimeout(() => {
      void refreshPortalData()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshPortalData])

  const membershipSummary = useMemo(
    () => computeMembershipSummary(membershipHistory, capDays),
    [membershipHistory, capDays],
  )

  const getMembershipCheckoutPreview = useCallback(
    (planId: string): MembershipCheckoutPreview | null => {
      const plan = plans.find((item) => item.id === planId && item.isSelling)
      if (!plan) return null

      const hasChain = Boolean(membershipSummary.chainEndDateIso)
      const startDateIso = membershipSummary.chainEndDateIso
        ? addDaysIso(membershipSummary.chainEndDateIso, 1)
        : todayIso()
      const endDateIso = addDaysIso(startDateIso, plan.durationDays)
      const totalRemainingDaysAfter = diffDaysFromToday(endDateIso)

      return {
        plan,
        statusAfterPayment: hasChain ? 'Upcoming' : 'Active',
        startDateIso,
        endDateIso,
        totalRemainingDaysAfter,
        capDays: membershipSummary.capDays,
        exceedsCap: totalRemainingDaysAfter > membershipSummary.capDays,
        maxAllowedDays: membershipSummary.maxAdditionalDays,
      }
    },
    [membershipSummary, plans],
  )

  const createMembershipOrder = useCallback(
    async (planId: string): Promise<ActionResult<PaymentOrder>> => {
      if (!env.useMockApi) {
        if (!isMembershipPurchaseAvailable) {
          return { ok: false, error: 'Thanh toán VietQR chưa khả dụng. Chưa có đơn nào được tạo.' }
        }
        try {
          const initiator = signInKeyOf(readStoredSession())
          const response = await purchaseMembershipApi({
            planId: Number(planId),
            paymentMethod: 'VIETQR',
          })
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          const plan = plans.find((p) => p.id === planId)
          const mappedOrder = mapOrderDtoToUi({
            id: response.orderId,
            orderCode: response.orderCode,
            transferContent: response.orderCode,
            orderType: 'MEMBERSHIP',
            itemId: response.membershipId,
            itemName: plan?.name ?? 'Gói thành viên',
            itemSubtitle: `${formatMembershipDate(response.startDate)} – ${formatMembershipDate(response.endDate)}`,
            amount: response.amount,
            status: response.status === 'PENDING_PAYMENT' ? 'PENDING' : response.status,
            createdAt: new Date().toISOString(),
            expiresAt: response.expiresAt,
          })
          setOrders((prev) => [mappedOrder, ...prev.filter((o) => o.id !== mappedOrder.id)])
          void reloadMemberships()
          return { ok: true, data: mappedOrder }
        } catch (error) {
          // A 409, or a lost response, can mean a pending membership now exists.
          void reloadMemberships()
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể tạo đơn mua gói thành viên.'),
            errorStatus: error instanceof ApiError ? error.status : undefined,
          }
        }
      }

      const preview = getMembershipCheckoutPreview(planId)
      if (!preview) {
        return { ok: false, error: 'Gói thành viên không còn được bán.' }
      }

      if (preview.exceedsCap) {
        return {
          ok: false,
          error: `Tổng thời hạn gói tối đa là ${preview.capDays} ngày. Bạn có thể mua thêm tối đa ${preview.maxAllowedDays} ngày.`,
        }
      }

      // UC15 R5: Only 1 pending membership order per member at a time
      const existingPending = orders.find(
        (item) =>
          item.orderType === ORDER_TYPE.Membership &&
          item.status === ORDER_STATUS.Pending &&
          item.expiresAtMs > Date.now(),
      )
      if (existingPending) {
        return {
          ok: false,
          error: 'Bạn đang có một đơn mua gói chờ thanh toán. Vui lòng thanh toán hoặc hủy đơn cũ.',
          existingOrderId: existingPending.id,
        }
      }

      const codeNum = String(orderSeq).padStart(8, '0')
      setOrderSeq((prev) => prev + 1)

      const newOrder: PaymentOrder = {
        id: `ord-${codeNum}`,
        orderCode: `DH${codeNum}`,
        transferContent: `DH${codeNum}`,
        orderType: ORDER_TYPE.Membership,
        itemId: preview.plan.id,
        itemName: preview.plan.name,
        itemSubtitle: `Tự tập hạ tầng · ${formatMembershipDate(preview.startDateIso)} – ${formatMembershipDate(preview.endDateIso)}`,
        amountVnd: preview.plan.priceVnd,
        status: ORDER_STATUS.Pending,
        bankName: 'MB Bank',
        bankAccountNumber: '0888 6868 9999',
        bankAccountName: 'KINETRA SPORTS CENTER',
        createdAtIso: new Date().toISOString(),
        expiresAtMs: Date.now() + ORDER_TTL_MS,
      }

      setOrders((prev) => [newOrder, ...prev])
      return { ok: true, data: newOrder }
    },
    [getMembershipCheckoutPreview, orderSeq, orders, plans, reloadMemberships],
  )

  const validateClassEligibility = useCallback(
    (target: OpenClassItem, ignoreSportName?: string): string | null => {
      if (target.enrolledCount >= target.capacity) {
        return 'Lớp đã đầy, không còn chỗ trống.'
      }

      const activeEnrollments = enrollments.filter((e) => e.status === 'Enrolled')
      if (activeEnrollments.some((e) => e.classId === target.id)) {
        return 'Bạn đã đăng ký lớp này.'
      }

      // BR-9: No two active/upcoming classes of the same sport
      const sameSport = activeEnrollments.find(
        (e) => e.sportName === target.sportName && e.sportName !== ignoreSportName,
      )
      if (sameSport) {
        return `Bạn đã có lớp "${sameSport.className}" cùng môn ${target.sportName}.`
      }

      // BR-2: No overlapping session times
      for (const existing of activeEnrollments) {
        const existingCls = openClasses.find((c) => c.id === existing.classId)
        if (!existingCls) continue
        const sharedDays = existingCls.daysOfWeek.filter((d) => target.daysOfWeek.includes(d))
        if (
          sharedDays.length > 0 &&
          hasTimeOverlap(existingCls.startTime, existingCls.endTime, target.startTime, target.endTime)
        ) {
          return `Lịch học bị trùng giờ với lớp "${existing.className}" (${existing.scheduleRuleLabel}).`
        }
      }

      return null
    },
    [enrollments, openClasses],
  )

  const activateClassEnrollment = useCallback(
    (cls: OpenClassItem, pricePaidVnd: number) => {
      const enrollmentId = `enr-${cls.id}-${Date.now()}`
      const nextEnrollment: MemberEnrollment = {
        id: enrollmentId,
        classId: cls.id,
        className: cls.name,
        sportName: cls.sportName,
        coachName: cls.coachName,
        roomName: cls.roomName,
        scheduleRuleLabel: cls.scheduleRuleLabel,
        startDateIso: cls.startDateIso,
        pricePaidVnd,
        hasStarted: false,
        status: 'Enrolled',
      }

      setEnrollments((prev) => [nextEnrollment, ...prev])
      setOpenClasses((prev) =>
        prev.map((item) =>
          item.id === cls.id
            ? { ...item, enrolledCount: Math.min(item.capacity, item.enrolledCount + 1) }
            : item,
        ),
      )

      const newSessions: MemberClassSession[] = cls.previewSessions.map((ps) => {
        const day = new Date(`${ps.dateIso}T00:00:00`).getDay()
        return {
          id: `ses-${enrollmentId}-${ps.index}`,
          enrollmentId,
          classId: cls.id,
          className: cls.name,
          sportName: cls.sportName,
          sessionNumber: ps.index,
          totalSessions: cls.totalSessions,
          dateIso: ps.dateIso,
          dayOfWeek: day === 0 ? 7 : day,
          startTime: cls.startTime,
          endTime: cls.endTime,
          roomName: ps.roomName,
          coachName: cls.coachName,
          status: 'Scheduled',
        }
      })

      setSessions((prev) =>
        [...prev, ...newSessions].sort((a, b) => a.dateIso.localeCompare(b.dateIso)),
      )
    },
    [],
  )

  const bookClass = useCallback(
    async (classId: string): Promise<ActionResult<{ order?: PaymentOrder; freeEnrolled?: boolean }>> => {
      if (!env.useMockApi) {
        try {
          const initiator = signInKeyOf(readStoredSession())
          const response = await createEnrollmentApi({
            classId: Number(classId),
            paymentMethod: 'VIETQR',
          })
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          if (response.status.toUpperCase() === 'ENROLLED' || !response.orderId) {
            await refreshPortalData()
            return { ok: true, data: { freeEnrolled: true } }
          }
          const mappedOrder: PaymentOrder = {
            ...mapOrderDtoToUi({
              id: response.orderId,
              orderCode: response.orderCode ?? `DH-${response.orderId}`,
              transferContent: response.orderCode ?? `DH-${response.orderId}`,
              orderType: 'CLASS_ENROLLMENT',
              itemId: response.classId,
              itemName: response.className,
              itemSubtitle: `Đăng ký lớp #${response.enrollmentId}`,
              amount: response.amount ?? 0,
              status: 'PENDING',
              createdAt: new Date().toISOString(),
              expiresAt: response.expiresAt ?? new Date(Date.now() + ORDER_TTL_MS).toISOString(),
            }),
            enrollmentId: String(response.enrollmentId),
          }
          setOrders((prev) => [mappedOrder, ...prev.filter((o) => o.id !== mappedOrder.id)])
          return { ok: true, data: { order: mappedOrder } }
        } catch (error) {
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể đăng ký lớp học này.'),
          }
        }
      }

      const target = openClasses.find((item) => item.id === classId)
      if (!target) {
        return { ok: false, error: 'Lớp không còn mở đăng ký.' }
      }

      const existingPending = orders.find(
        (o) =>
          o.orderType === ORDER_TYPE.ClassEnrollment &&
          o.itemId === classId &&
          o.status === ORDER_STATUS.Pending &&
          o.expiresAtMs > Date.now(),
      )
      if (existingPending) {
        return {
          ok: false,
          error: 'Bạn đang có đơn chờ thanh toán cho lớp này.',
          existingOrderId: existingPending.id,
        }
      }

      const validationError = validateClassEligibility(target)
      if (validationError) {
        return { ok: false, error: validationError }
      }

      // FR-3.9: Free class (price === 0) enrolls immediately without an order
      if (target.priceVnd === 0) {
        activateClassEnrollment(target, 0)
        return { ok: true, data: { freeEnrolled: true } }
      }

      const codeNum = String(orderSeq).padStart(8, '0')
      setOrderSeq((prev) => prev + 1)

      const newOrder: PaymentOrder = {
        id: `ord-${codeNum}`,
        orderCode: `DH${codeNum}`,
        transferContent: `DH${codeNum}`,
        orderType: ORDER_TYPE.ClassEnrollment,
        itemId: target.id,
        itemName: target.name,
        itemSubtitle: `Lớp ${target.totalSessions} buổi · ${target.scheduleRuleLabel}`,
        amountVnd: target.priceVnd,
        status: ORDER_STATUS.Pending,
        bankName: 'MB Bank',
        bankAccountNumber: '0888 6868 9999',
        bankAccountName: 'KINETRA SPORTS CENTER',
        createdAtIso: new Date().toISOString(),
        expiresAtMs: Date.now() + ORDER_TTL_MS,
      }

      setOrders((prev) => [newOrder, ...prev])
      return { ok: true, data: { order: newOrder } }
    },
    [
      activateClassEnrollment,
      openClasses,
      orderSeq,
      orders,
      refreshPortalData,
      validateClassEligibility,
    ],
  )

  const cancelPendingOrder = useCallback(
    async (order: string | PaymentOrder): Promise<ActionResult> => {
      const orderId = typeof order === 'string' ? order : order.id
      const cached = ordersRef.current.find((o) => o.id === orderId)
      const target = typeof order === 'string' ? cached : order
      if (!target || target.status !== ORDER_STATUS.Pending) {
        return { ok: false, error: 'Đơn không còn ở trạng thái Chờ thanh toán.' }
      }

      if (!env.useMockApi) {
        if (target.orderType === ORDER_TYPE.ClassEnrollment) {
          const enrollmentId = target.enrollmentId ?? cached?.enrollmentId
          if (!enrollmentId) {
            return {
              ok: false,
              error: 'Không tìm thấy mã đăng ký lớp để hủy đơn. Vui lòng kiểm tra lại trạng thái đơn khi hết hạn.',
            }
          }
          try {
            const initiator = signInKeyOf(readStoredSession())
            await cancelEnrollmentApi(enrollmentId, 'Học viên hủy đơn chờ thanh toán')
            if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
            setOrders((prev) =>
              prev.map((o) => (o.id === orderId ? { ...o, status: ORDER_STATUS.Cancelled } : o)),
            )
            await refreshPortalData()
            return { ok: true }
          } catch (error) {
            return {
              ok: false,
              error: toErrorMessage(error, 'Không thể hủy đơn đăng ký lớp chờ thanh toán.'),
            }
          }
        }

        if (!env.useMockPayments) {
          if (target.orderType !== ORDER_TYPE.Membership) {
            return { ok: false, error: 'Chưa hỗ trợ hủy đơn chênh lệch chuyển lớp.' }
          }
          const initiator = signInKeyOf(readStoredSession())
          try {
            await cancelMembershipOrderApi(orderId)
            if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
            await refreshPortalData()
            return isStoredSignIn(initiator) ? { ok: true } : SIGN_IN_CHANGED
          } catch (error) {
            return { ok: false, error: toErrorMessage(error, 'Không thể hủy đơn mua gói.') }
          }
        }
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: ORDER_STATUS.Cancelled } : o)),
      )
      return { ok: true }
    },
    [refreshPortalData],
  )

  const cancelPaidEnrollment = useCallback(
    async (enrollmentId: string): Promise<ActionResult<{ status: string; scheduleRefreshed: boolean }>> => {
      if (!env.useMockApi) {
        try {
          // The server decides AWAITING_REFUND vs CANCELLED (policy.member_cancel_refund_hours); show what it returns.
          if (cancelRequested.current.has(enrollmentId)) {
            return { ok: false, error: 'Đăng ký này đang được hủy hoặc đã được hủy.' }
          }
          cancelRequested.current.add(enrollmentId)
          // The answer may arrive after this sign-in was replaced (for example in another tab). Whose request it was is
          // decided here, before the await, and checked after it, like the other member actions.
          const initiator = signInKeyOf(readStoredSession())
          let result: Awaited<ReturnType<typeof cancelEnrollmentApi>>
          try {
            result = await cancelEnrollmentApi(enrollmentId, 'Học viên tự hủy trước khai giảng')
          } catch (error) {
            // The server refused or never answered: the member may try again.
            cancelRequested.current.delete(enrollmentId)
            if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
            return {
              ok: false,
              error: toErrorMessage(error, 'Không thể hủy đăng ký lớp học này.'),
            }
          }
          // The server did cancel it, but this is no longer the signed-in member's page: touch nothing of the current
          // sign-in (no load invalidation, no state, no result) and let its own schedule load finish.
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          // The cancellation is done. Reconcile with the authoritative answer before reloading, so a failed reload
          // cannot leave the cancelled enrolment (and its cancel button) on screen. Loads already in flight are dropped:
          // they were requested before the cancellation and would bring the enrolment back.
          portalLoad.current += 1
          setSessions((prev) => prev.filter((item) => item.enrollmentId !== enrollmentId))
          setEnrollments((prev) => prev.filter((item) => item.id !== enrollmentId))
          await refreshPortalData()
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          return {
            ok: true,
            data: { status: result.status, scheduleRefreshed: scheduleReadOk.current },
          }
        } catch (error) {
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể hủy đăng ký lớp học này.'),
          }
        }
      }

      const target = enrollments.find((e) => e.id === enrollmentId)
      if (!target || target.status !== 'Enrolled') {
        return { ok: false, error: 'Đăng ký không hợp lệ.' }
      }
      if (target.hasStarted) {
        return { ok: false, error: 'Lớp đã khai giảng, không thể hủy đăng ký.' }
      }

      setEnrollments((prev) =>
        prev.map((e) => (e.id === enrollmentId ? { ...e, status: 'Cancelled' } : e)),
      )
      setSessions((prev) => prev.filter((s) => s.enrollmentId !== enrollmentId))
      setOpenClasses((prev) =>
        prev.map((c) =>
          c.id === target.classId ? { ...c, enrolledCount: Math.max(0, c.enrolledCount - 1) } : c,
        ),
      )
      return { ok: true, data: { status: 'CANCELLED', scheduleRefreshed: true } }
    },
    [enrollments, refreshPortalData],
  )

  const chooseCancelledClassRefund = useCallback(
    async (noticeId: string): Promise<ActionResult<CancelledChoiceOutcome>> => {
      if (!env.useMockApi) {
        const initiator = signInKeyOf(readStoredSession())
        const owner = accountIdOf(readStoredSession())
        const key = `${initiator ?? ''}:${noticeId}`
        // One choice per notice: a second click, the other action, or a reload while an earlier request is unsettled is refused.
        if (choiceRequests.current.has(key) || (owner && readChoiceLedger(owner, noticeId))) {
          return { ok: false, error: 'Lựa chọn trước đó đang được xử lý hoặc chưa xác định được kết quả.' }
        }
        choiceRequests.current.set(key, 'pending')
        // Written before the request leaves: a reload during it leaves this entry, and the outcome is then unknown.
        if (owner) writeChoiceLedger(owner, noticeId, { state: 'in-flight', choice: 'REFUND', at: Date.now() })
        setLedgerVersion((version) => version + 1)
        let response: unknown
        try {
          response = await submitCancelledClassChoiceApi(noticeId, { choice: 'REFUND' })
        } catch (error) {
          // Only a rejection the backend contract proves harmless releases the lock; anything else may hide a commit.
          const rejected = isConfirmedRejection(error)
          if (rejected) {
            choiceRequests.current.delete(key)
            if (owner) removeChoiceLedger(owner, noticeId)
          } else {
            choiceRequests.current.set(key, 'unknown')
            if (owner) writeChoiceLedger(owner, noticeId, { state: 'unknown', choice: 'REFUND', at: Date.now() })
          }
          setLedgerVersion((version) => version + 1)
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          if (!rejected) return { ok: false, outcomeUnknown: true, error: 'Chưa xác định được kết quả.' }
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể gửi yêu cầu hoàn tiền.'),
            errorStatus: error instanceof ApiError ? error.status : undefined,
          }
        }
        // HTTP 200 is not enough: the body must show the enrolment awaiting its refund, otherwise the outcome is unknown.
        if (validateChoiceResponse(response, { noticeId, choice: 'REFUND' })?.kind !== 'refund') {
          choiceRequests.current.set(key, 'unknown')
          if (owner) writeChoiceLedger(owner, noticeId, { state: 'unknown', choice: 'REFUND', at: Date.now() })
          setLedgerVersion((version) => version + 1)
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          return { ok: false, outcomeUnknown: true, error: 'Chưa xác định được kết quả.' }
        }
        // Accepted by the server. From here on the request is never sent again, whatever the reload does.
        choiceRequests.current.set(key, 'accepted')
        if (owner) writeChoiceLedger(owner, noticeId, { state: 'accepted', choice: 'REFUND', at: Date.now() })
        setLedgerVersion((version) => version + 1)
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        setCancelledChoices((prev) =>
          prev.map((item) => (item.id === noticeId ? { ...item, status: 'PendingRefund' } : item)),
        )
        const refreshed = await loadPortalData()
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        return { ok: true, data: { refreshed } }
      }

      const notice = cancelledChoices.find((item) => item.id === noticeId)
      if (!notice || notice.status !== 'PendingChoice') {
        return { ok: false, error: 'Đăng ký này không còn ở trạng thái Chờ chọn.' }
      }
      setCancelledChoices((prev) =>
        prev.map((item) =>
          item.id === noticeId ? { ...item, status: 'PendingRefund' } : item,
        ),
      )
      return { ok: true, data: { refreshed: true } }
    },
    [cancelledChoices, loadPortalData],
  )

  const reconcileCancelledChoice = useCallback(
    async (noticeId: string): Promise<ActionResult<{ outcome: ChoiceReconciliation }>> => {
      if (env.useMockApi) return { ok: true, data: { outcome: 'released' } }
      const initiator = signInKeyOf(readStoredSession())
      const owner = accountIdOf(readStoredSession())
      const key = `${initiator ?? ''}:${noticeId}`
      let raw: unknown
      try {
        raw = await getMemberDashboardApi()
      } catch (error) {
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        return { ok: false, error: toLoadFailure(error).message }
      }
      if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
      // An incomplete body proves nothing: the lock stays and the member can read again.
      const snapshot = validateDashboard(raw)
      if (!snapshot || !owner) {
        return { ok: false, error: 'Máy chủ trả về dữ liệu chưa đầy đủ nên chưa thể xác định kết quả. Hãy kiểm tra lại sau.' }
      }
      const differenceOrders = snapshot.pendingOrders.filter(isDifferenceOrder)
      setPendingDifferenceOrders(differenceOrders.map(mapPendingOrderDtoToUi))
      const before = readChoiceLedger(owner, noticeId)
      settleChoiceLedger(owner, snapshot)
      const after = readChoiceLedger(owner, noticeId)
      setLedgerVersion((version) => version + 1)
      const stillAwaiting = snapshot.todoItems.some(
        (todo) => isCancelledNotice(todo) && String(todo.referenceId) === noticeId,
      )
      let outcome: ChoiceReconciliation
      if (!stillAwaiting) {
        choiceRequests.current.set(key, 'accepted')
        outcome = 'closed'
      } else if (before && !after) {
        // The pending order seen earlier for this transfer is gone and the notice awaits again: that request is settled.
        choiceRequests.current.delete(key)
        outcome = 'released'
      } else if (differenceOrders.length > 0) {
        outcome = 'pending-order'
      } else {
        // No order is visible, but a missing order does not show the earlier request was never applied.
        outcome = 'unresolved'
      }
      await loadPortalData()
      return isStoredSignIn(initiator) ? { ok: true, data: { outcome } } : SIGN_IN_CHANGED
    },
    [loadPortalData],
  )

  const chooseCancelledClassTransfer = useCallback(
    async (
      noticeId: string,
      targetClassId: string,
    ): Promise<ActionResult<CancelledChoiceOutcome & { order?: PaymentOrder }>> => {
      if (!env.useMockApi) {
        const initiator = signInKeyOf(readStoredSession())
        const owner = accountIdOf(readStoredSession())
        const key = `${initiator ?? ''}:${noticeId}`
        if (choiceRequests.current.has(key) || (owner && readChoiceLedger(owner, noticeId))) {
          return { ok: false, error: 'Lựa chọn trước đó đang được xử lý hoặc chưa xác định được kết quả.' }
        }
        const targetClassName = openClasses.find((item) => item.id === targetClassId)?.name
        const ledgerBase = { choice: 'TRANSFER' as const, targetClassName }
        choiceRequests.current.set(key, 'pending')
        if (owner) writeChoiceLedger(owner, noticeId, { ...ledgerBase, state: 'in-flight', at: Date.now() })
        setLedgerVersion((version) => version + 1)
        let raw: unknown
        try {
          raw = await submitCancelledClassChoiceApi(noticeId, {
            choice: 'TRANSFER',
            targetClassId: Number(targetClassId),
          })
        } catch (error) {
          const rejected = isConfirmedRejection(error)
          if (rejected) {
            choiceRequests.current.delete(key)
            if (owner) removeChoiceLedger(owner, noticeId)
          } else {
            choiceRequests.current.set(key, 'unknown')
            if (owner) writeChoiceLedger(owner, noticeId, { ...ledgerBase, state: 'unknown', at: Date.now() })
          }
          setLedgerVersion((version) => version + 1)
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          if (!rejected) return { ok: false, outcomeUnknown: true, error: 'Chưa xác định được kết quả.' }
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể chuyển sang lớp đã chọn.'),
            errorStatus: error instanceof ApiError ? error.status : undefined,
          }
        }
        const validated = validateChoiceResponse(raw, { noticeId, choice: 'TRANSFER', targetClassId })
        if (!validated || validated.kind === 'refund') {
          // HTTP 200 with a body that does not match the contract: nothing is invented, the outcome is unknown.
          choiceRequests.current.set(key, 'unknown')
          if (owner) writeChoiceLedger(owner, noticeId, { ...ledgerBase, state: 'unknown', at: Date.now() })
          setLedgerVersion((version) => version + 1)
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          return { ok: false, outcomeUnknown: true, error: 'Chưa xác định được kết quả.' }
        }
        if (validated.kind === 'paid-transfer') {
          const response = raw as { classId: number; className: string; priceDiff: number }
          // A pending difference order keeps the source enrolment waiting; the server refuses another choice until
          // that order is paid or expires. The ledger keeps the choice locked across a reload until a read settles it.
          choiceRequests.current.delete(key)
          if (owner) writeChoiceLedger(owner, noticeId, { ...ledgerBase, state: 'order-observed', at: Date.now() })
          setLedgerVersion((version) => version + 1)
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          const mappedOrder = mapOrderDtoToUi({
            id: validated.orderId,
            orderCode: validated.orderCode,
            transferContent: validated.orderCode,
            orderType: 'CLASS_TRANSFER_DIFF',
            itemId: response.classId,
            itemName: `Chênh lệch chuyển lớp → ${response.className}`,
            itemSubtitle: 'Bù chênh lệch học phí chuyển lớp',
            amount: validated.amount,
            status: 'PENDING',
            createdAt: new Date().toISOString(),
            expiresAt: validated.expiresAt,
          })
          setOrders((prev) => [mappedOrder, ...prev.filter((o) => o.id !== mappedOrder.id)])
          // Until the next read says otherwise, the notice must not offer another choice.
          setPendingDifferenceOrders((prev) => [mappedOrder, ...prev.filter((o) => o.id !== mappedOrder.id)])
          return { ok: true, data: { order: mappedOrder, refreshed: true } }
        }
        // Free transfer accepted: never submitted again, whatever the reload does.
        choiceRequests.current.set(key, 'accepted')
        if (owner) writeChoiceLedger(owner, noticeId, { ...ledgerBase, state: 'accepted', at: Date.now() })
        setLedgerVersion((version) => version + 1)
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        setCancelledChoices((prev) =>
          prev.map((item) => (item.id === noticeId ? { ...item, status: 'Transferred' } : item)),
        )
        const refreshed = await loadPortalData()
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        return { ok: true, data: { refreshed } }
      }

      const notice = cancelledChoices.find((item) => item.id === noticeId)
      if (!notice || notice.status !== 'PendingChoice') {
        return { ok: false, error: 'Đăng ký này không còn ở trạng thái Chờ chọn.' }
      }

      const targetClass = openClasses.find((item) => item.id === targetClassId)
      if (!targetClass) {
        return { ok: false, error: 'Lớp đích không tồn tại hoặc đã đóng.' }
      }

      const eligibilityError = validateClassEligibility(targetClass, notice.sportName)
      if (eligibilityError) {
        return { ok: false, error: eligibilityError }
      }

      const paidAmountVnd = notice.paidAmountVnd ?? 0
      const diffAmount = targetClass.priceVnd - paidAmountVnd
      if (diffAmount <= 0) {
        activateClassEnrollment(targetClass, paidAmountVnd)
        setCancelledChoices((prev) =>
          prev.map((item) =>
            item.id === noticeId
              ? {
                  ...item,
                  status: 'Transferred',
                  transferredToClassName: targetClass.name,
                }
              : item,
          ),
        )
        return { ok: true, data: { refreshed: true } }
      }

      // BR-6: Target class is pricier -> create 15-min diff order
      const codeNum = String(orderSeq).padStart(8, '0')
      setOrderSeq((prev) => prev + 1)

      const diffOrder: PaymentOrder = {
        id: `ord-${codeNum}`,
        orderCode: `DH${codeNum}`,
        transferContent: `DH${codeNum}`,
        orderType: ORDER_TYPE.ClassTransferDiff,
        itemId: targetClass.id,
        itemName: `Chênh lệch chuyển lớp → ${targetClass.name}`,
        itemSubtitle: `Từ ${notice.className} · Bù chênh lệch học phí`,
        amountVnd: diffAmount,
        status: ORDER_STATUS.Pending,
        bankName: 'MB Bank',
        bankAccountNumber: '0888 6868 9999',
        bankAccountName: 'KINETRA SPORTS CENTER',
        createdAtIso: new Date().toISOString(),
        expiresAtMs: Date.now() + ORDER_TTL_MS,
        transferSourceNoticeId: noticeId,
      }

      setOrders((prev) => [diffOrder, ...prev])
      return { ok: true, data: { order: diffOrder, refreshed: true } }
    },
    [
      activateClassEnrollment,
      cancelledChoices,
      loadPortalData,
      openClasses,
      orderSeq,
      validateClassEligibility,
    ],
  )

  const refreshOrderStatus = useCallback(
    async (orderId: string): Promise<ActionResult<PaymentOrder>> => {
      // Temporary mock exception: /api/orders/{id} is not yet merged on dev
      if (env.useMockApi || env.useMockPayments) {
        const existing = ordersRef.current.find((o) => o.id === orderId)
        return existing
          ? { ok: true, data: existing }
          : { ok: false, error: 'Không tìm thấy đơn thanh toán.' }
      }

      try {
        const initiator = signInKeyOf(readStoredSession())
        const dto = await getOrderDetailApi(orderId)
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        const mapped = mapOrderDtoToUi(dto)
        const previous = ordersRef.current.find((o) => o.id === orderId)
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === mapped.id)
          return exists ? prev.map((o) => (o.id === mapped.id ? mapped : o)) : [mapped, ...prev]
        })

        // Refresh memberships, schedule, and receipts right when webhook marks order PAID
        if (mapped.status === ORDER_STATUS.Paid && previous?.status !== ORDER_STATUS.Paid) {
          await refreshPortalData()
        }

        return { ok: true, data: mapped }
      } catch (error) {
        return {
          ok: false,
          error: toErrorMessage(error, 'Không thể kiểm tra trạng thái đơn thanh toán.'),
        }
      }
    },
    [refreshPortalData],
  )

  const downloadReceiptPdf = useCallback(
    async (receiptId: string): Promise<ActionResult<{ blob: Blob; filename?: string }>> => {
      // Temporary mock exception: /api/invoices/{id}/pdf is not yet merged on dev
      if (env.useMockApi || env.useMockPayments) {
        return { ok: false, error: 'MOCK_MODE_PRINT_FALLBACK' }
      }
      try {
        const initiator = signInKeyOf(readStoredSession())
        const result = await downloadInvoicePdfApi(receiptId)
        if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
        return { ok: true, data: result }
      } catch (error) {
        return {
          ok: false,
          error: toErrorMessage(error, 'Không thể tải tệp PDF biên nhận từ máy chủ.'),
        }
      }
    },
    [],
  )

  const simulateOrderPaid = useCallback(
    (orderId: string): ActionResult<PaymentOrder> => {
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, error: 'Không tìm thấy đơn thanh toán.' }
      if (target.status === ORDER_STATUS.Paid) return { ok: true, data: target }

      const receiptCode = `BN2026-${target.orderCode.slice(-6)}`
      const paidAtIso = new Date().toISOString()

      const updatedOrder: PaymentOrder = {
        ...target,
        status: ORDER_STATUS.Paid,
        paidAtIso,
        receiptCode,
      }

      setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)))

      // Issue internal receipt (UC38)
      const newReceipt: ReceiptRecord = {
        id: `rcpt-${Date.now()}`,
        receiptCode,
        orderCode: target.orderCode,
        issuedAtIso: paidAtIso,
        memberName: session?.user.fullName ?? 'Nguyễn Minh Khôi',
        memberCode: session?.user.memberCode ?? 'M000123',
        itemDescription: `${target.itemName} (${target.itemSubtitle})`,
        amountVnd: target.amountVnd,
        paymentMethod: 'VietQR',
        status: RECEIPT_STATUS.Issued,
      }
      setReceipts((prev) => [newReceipt, ...prev])

      // Activate purchased item
      if (target.orderType === ORDER_TYPE.Membership) {
        const preview = getMembershipCheckoutPreview(target.itemId)
        if (preview) {
          const nextHistoryItem: MembershipHistoryItem = {
            id: `mh-${Date.now()}`,
            title: preview.plan.name,
            periodLabel: `${formatMembershipDate(preview.startDateIso)} – ${formatMembershipDate(preview.endDateIso)}`,
            amountVnd: target.amountVnd,
            paymentNote: 'VietQR',
            status:
              preview.statusAfterPayment === 'Active'
                ? MEMBERSHIP_STATUS.Active
                : MEMBERSHIP_STATUS.Upcoming,
            startDateIso: preview.startDateIso,
            endDateIso: preview.endDateIso,
          }
          setMembershipHistory((prev) => [nextHistoryItem, ...prev])
        }
      } else if (
        target.orderType === ORDER_TYPE.ClassEnrollment ||
        target.orderType === ORDER_TYPE.ClassTransferDiff
      ) {
        const cls = openClasses.find((c) => c.id === target.itemId)
        if (cls) {
          activateClassEnrollment(cls, cls.priceVnd)
        }
        if (target.transferSourceNoticeId) {
          setCancelledChoices((prev) =>
            prev.map((item) =>
              item.id === target.transferSourceNoticeId
                ? {
                    ...item,
                    status: 'Transferred',
                    transferredToClassName: cls?.name ?? target.itemName,
                  }
                : item,
            ),
          )
        }
      }

      return { ok: true, data: updatedOrder }
    },
    [activateClassEnrollment, getMembershipCheckoutPreview, openClasses, orders, session],
  )

  const simulateOrderExpired = useCallback(
    (orderId: string): ActionResult<PaymentOrder> => {
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, error: 'Không tìm thấy đơn thanh toán.' }

      const updatedOrder: PaymentOrder = {
        ...target,
        status: ORDER_STATUS.Expired,
        expiresAtMs: Date.now() - 1000,
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)))
      return { ok: true, data: updatedOrder }
    },
    [orders],
  )

  const simulateOrderAnomaly = useCallback(
    (orderId: string, reason?: string): ActionResult<PaymentOrder> => {
      const target = orders.find((o) => o.id === orderId)
      if (!target) return { ok: false, error: 'Không tìm thấy đơn thanh toán.' }

      const updatedOrder: PaymentOrder = {
        ...target,
        status: ORDER_STATUS.NeedsResolution,
        anomalyCode: `EXC-${target.orderCode.slice(-4)}`,
        anomalyReason:
          reason ??
          (target.orderType === ORDER_TYPE.Membership
            ? 'Số tiền chuyển khoản không khớp với giá trị đơn hàng.'
            : 'Chuyển khoản sau khi đơn hết hạn và lớp vừa đạt sĩ số tối đa.'),
      }
      setOrders((prev) => prev.map((o) => (o.id === orderId ? updatedOrder : o)))
      return { ok: true, data: updatedOrder }
    },
    [orders],
  )

  const createSupportTicket = useCallback(
    async (input: CreateSupportTicketInput): Promise<ActionResult<SupportTicket>> => {
      if (!env.useMockApi) {
        const initiator = signInKeyOf(readStoredSession())
        try {
          const dto = await createSupportTicketApi({
            category: mapUiCategoryToApiCode(input.category),
            title: input.title.trim(),
            content: input.content.trim(),
            images: input.images,
            roomId: input.roomId ? Number(input.roomId) : undefined,
            equipmentId: input.equipmentId ? Number(input.equipmentId) : undefined,
          })
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          // M12 reads the server list itself, so real tickets are not cached here.
          return { ok: true, data: mapSupportTicketDtoToUi(dto) }
        } catch (error) {
          if (!isStoredSignIn(initiator)) return SIGN_IN_CHANGED
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể gửi phiếu hỗ trợ.'),
            errorStatus: error instanceof ApiError ? error.status : undefined,
            fieldErrors: error instanceof ApiError ? error.fieldErrors : undefined,
          }
        }
      }

      const ticketCode = `HT-2026-${String(ticketSeq).padStart(4, '0')}`
      setTicketSeq((prev) => prev + 1)
      const created: SupportTicket = {
        id: `tkt-${Date.now()}`,
        ticketCode,
        category: input.category,
        title: input.title.trim(),
        content: input.content.trim(),
        roomName: input.roomName,
        equipmentName: input.equipmentName,
        status: TICKET_STATUS.New,
        createdAtIso: new Date().toISOString(),
        replies: [],
      }
      setTickets((prev) => [created, ...prev])
      return { ok: true, data: created }
    },
    [ticketSeq],
  )

  const value = useMemo<MemberPortalContextValue>(
    () => ({
      plans,
      plansStatus,
      reloadPlans,
      membershipsStatus,
      reloadMemberships,
      membershipHistory,
      membershipSummary,
      openClasses,
      enrollments,
      sessions,
      cancelledChoices,
      todoItems,
      orders,
      pendingDifferenceOrders,
      unresolvedChoices,
      receipts,
      tickets,
      isLoadingPortalData,
      portalDataError,
      scheduleStatus,
      portalReadStatus,
      refreshPortalData,
      getMembershipCheckoutPreview,
      createMembershipOrder,
      bookClass,
      cancelPendingOrder,
      cancelPaidEnrollment,
      chooseCancelledClassRefund,
      chooseCancelledClassTransfer,
      reconcileCancelledChoice,
      refreshOrderStatus,
      downloadReceiptPdf,
      simulateOrderPaid,
      simulateOrderExpired,
      simulateOrderAnomaly,
      createSupportTicket,
    }),
    [
      plans,
      plansStatus,
      reloadPlans,
      membershipsStatus,
      reloadMemberships,
      membershipHistory,
      membershipSummary,
      openClasses,
      enrollments,
      sessions,
      cancelledChoices,
      todoItems,
      orders,
      pendingDifferenceOrders,
      unresolvedChoices,
      receipts,
      tickets,
      isLoadingPortalData,
      portalDataError,
      scheduleStatus,
      portalReadStatus,
      refreshPortalData,
      getMembershipCheckoutPreview,
      createMembershipOrder,
      bookClass,
      cancelPendingOrder,
      cancelPaidEnrollment,
      chooseCancelledClassRefund,
      chooseCancelledClassTransfer,
      reconcileCancelledChoice,
      refreshOrderStatus,
      downloadReceiptPdf,
      simulateOrderPaid,
      simulateOrderExpired,
      simulateOrderAnomaly,
      createSupportTicket,
    ],
  )

  return <MemberPortalContext.Provider value={value}>{children}</MemberPortalContext.Provider>
}
