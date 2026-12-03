import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { env } from '@/config/env'
import {
  getMyMembershipsApi,
  getPublicMembershipPlansApi,
  mapMyMembershipsToHistory,
  mapPlanDtoToUi,
  purchaseMembershipApi,
} from '@/features/membership/api/membershipApi'
import {
  MEMBERSHIP_STATUS,
  type MembershipCheckoutPreview,
  type MembershipHistoryItem,
  type MembershipPlan,
  type MembershipSummary,
} from '@/features/membership/types/membership.types'
import {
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
} from '@/features/scheduling/api/schedulingApi'
import type {
  CancelledClassChoiceItem,
  MemberClassSession,
  MemberEnrollment,
  OpenClassItem,
} from '@/features/scheduling/types/scheduling.types'
import {
  createSupportTicketApi,
  getSupportTicketsApi,
  mapSupportTicketDtoToUi,
  mapUiCategoryToApiCode,
} from '@/features/support/api/supportApi'
import {
  TICKET_STATUS,
  type CreateSupportTicketInput,
  type SupportTicket,
} from '@/features/support/types/support.types'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { useAuth } from '@/hooks/useAuth'
import { ApiError } from '@/lib/http/httpClient'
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
import { addDaysIso, diffDaysFromToday, formatDateVn, todayIso } from '@/utils/date'
import {
  MemberPortalContext,
  type ActionResult,
  type MemberPortalContextValue,
} from './memberPortalContext'

function computeMembershipSummary(history: MembershipHistoryItem[]): MembershipSummary {
  const active = history.find((item) => item.status === MEMBERSHIP_STATUS.Active)
  const upcoming = [...history]
    .filter((item) => item.status === MEMBERSHIP_STATUS.Upcoming)
    .sort((a, b) => (a.endDateIso ?? '').localeCompare(b.endDateIso ?? ''))
    .at(-1)

  const chainEndIso = upcoming?.endDateIso ?? active?.endDateIso ?? null
  const remainingDays = chainEndIso ? diffDaysFromToday(chainEndIso) : 0
  const maxAdditionalDays = Math.max(0, MEMBERSHIP_CAP_DAYS - remainingDays)

  return {
    activePlanName: active?.title ?? null,
    activeStartDateIso: active?.startDateIso ?? null,
    activeEndDateIso: active?.endDateIso ?? null,
    remainingDays: active?.endDateIso ? diffDaysFromToday(active.endDateIso) : 0,
    upcomingPlanName: upcoming?.title ?? null,
    upcomingStartDateIso: upcoming?.startDateIso ?? null,
    upcomingEndDateIso: upcoming?.endDateIso ?? null,
    chainEndDateIso: chainEndIso,
    maxAdditionalDays,
    capDays: MEMBERSHIP_CAP_DAYS,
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

export function MemberPortalProvider({ children }: { children: ReactNode }) {
  const { session, isAuthenticated } = useAuth()
  const [plans, setPlans] = useState<MembershipPlan[]>(() =>
    env.useMockApi ? INITIAL_MEMBERSHIP_PLANS : [],
  )
  const [membershipHistory, setMembershipHistory] = useState<MembershipHistoryItem[]>(() =>
    env.useMockApi ? createInitialMembershipHistory() : [],
  )
  const [openClasses, setOpenClasses] = useState<OpenClassItem[]>(() =>
    env.useMockApi ? INITIAL_OPEN_CLASSES : [],
  )
  const [enrollments, setEnrollments] = useState<MemberEnrollment[]>(() =>
    env.useMockApi ? INITIAL_ENROLLMENTS : [],
  )
  const [sessions, setSessions] = useState<MemberClassSession[]>(() =>
    env.useMockApi ? INITIAL_SESSIONS : [],
  )
  const [cancelledChoices, setCancelledChoices] = useState<CancelledClassChoiceItem[]>(() =>
    env.useMockApi ? INITIAL_CANCELLED_CHOICES : [],
  )
  const [orders, setOrders] = useState<PaymentOrder[]>(() =>
    env.useMockApi || env.useMockPayments ? createInitialOrders() : [],
  )
  const ordersRef = useRef<PaymentOrder[]>(orders)
  useEffect(() => {
    ordersRef.current = orders
  }, [orders])
  const [receipts, setReceipts] = useState<ReceiptRecord[]>(() =>
    env.useMockApi || env.useMockPayments ? INITIAL_RECEIPTS : [],
  )
  const [tickets, setTickets] = useState<SupportTicket[]>(() =>
    env.useMockApi ? INITIAL_TICKETS : [],
  )
  const [isLoadingPortalData, setIsLoadingPortalData] = useState(false)
  const [portalDataError, setPortalDataError] = useState<string | null>(null)
  const [orderSeq, setOrderSeq] = useState(852)
  const [ticketSeq, setTicketSeq] = useState(189)

  const refreshPortalData = useCallback(async () => {
    if (env.useMockApi) return

    setIsLoadingPortalData(true)
    setPortalDataError(null)

    try {
      const [plansRes, classesRes] = await Promise.allSettled([
        getPublicMembershipPlansApi(),
        getPublicClassesApi({ page: 1, pageSize: 50 }),
      ])

      if (plansRes.status === 'fulfilled') {
        setPlans(plansRes.value.map(mapPlanDtoToUi))
      }
      if (classesRes.status === 'fulfilled') {
        setOpenClasses(classesRes.value.items.map(mapPublicClassDtoToUi))
      }

      if (!isAuthenticated || session?.user.role !== USER_ROLE.Member) return

      const [membershipsRes, scheduleRes, dashboardRes, ticketsRes] = await Promise.allSettled([
        getMyMembershipsApi(),
        getMemberScheduleApi(),
        getMemberDashboardApi(),
        getSupportTicketsApi({ page: 1, pageSize: 50 }),
      ])

      if (membershipsRes.status === 'fulfilled') {
        setMembershipHistory(mapMyMembershipsToHistory(membershipsRes.value))
      }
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
        if (realPendingOrders.length > 0) {
          setOrders((prev) => {
            const realIds = new Set(realPendingOrders.map((o) => o.id))
            return [...realPendingOrders, ...prev.filter((o) => !realIds.has(o.id))]
          })
        }
      }
      if (dashboardRes.status === 'fulfilled') {
        const cancelledTodos = (dashboardRes.value.todoItems ?? []).filter((item) =>
          item.type.toUpperCase().includes('CANCELLED'),
        )
        if (cancelledTodos.length > 0) {
          setCancelledChoices(
            cancelledTodos.map((todo) => ({
              id: String(todo.referenceId),
              className: todo.title,
              sportName: 'Kinetra',
              courseName: todo.title,
              paidAmountVnd: 0,
              daysLeftToChoose: todo.deadline
                ? Math.max(0, diffDaysFromToday(todo.deadline.slice(0, 10)))
                : 7,
              cancelledReason: 'Lớp đã bị trung tâm hủy — vui lòng chọn chuyển lớp hoặc hoàn tiền.',
              status: 'PendingChoice',
            })),
          )
        }
      }
      if (ticketsRes.status === 'fulfilled') {
        setTickets(ticketsRes.value.items.map(mapSupportTicketDtoToUi))
      }

      // Temporary mock exception: /api/orders/* and /api/invoices/* are not yet merged on dev
      if (!env.useMockPayments) {
        const [ordersRes, invoicesRes] = await Promise.allSettled([
          getMyOrdersApi({ page: 1, pageSize: 50 }),
          getMyInvoicesApi({ page: 1, pageSize: 50 }),
        ])
        if (ordersRes.status === 'fulfilled') {
          setOrders(ordersRes.value.items.map(mapOrderDtoToUi))
        }
        if (invoicesRes.status === 'fulfilled') {
          setReceipts(invoicesRes.value.items.map(mapInvoiceDtoToReceiptUi))
        }
      }
    } catch (error) {
      setPortalDataError(toErrorMessage(error, 'Không thể tải dữ liệu Cổng Học viên từ máy chủ.'))
    } finally {
      setIsLoadingPortalData(false)
    }
  }, [isAuthenticated, session])

  useEffect(() => {
    if (env.useMockApi) return
    const timer = window.setTimeout(() => {
      void refreshPortalData()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refreshPortalData])

  const membershipSummary = useMemo(
    () => computeMembershipSummary(membershipHistory),
    [membershipHistory],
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
        capDays: MEMBERSHIP_CAP_DAYS,
        exceedsCap: totalRemainingDaysAfter > MEMBERSHIP_CAP_DAYS,
        maxAllowedDays: membershipSummary.maxAdditionalDays,
      }
    },
    [membershipSummary, plans],
  )

  const createMembershipOrder = useCallback(
    async (planId: string): Promise<ActionResult<PaymentOrder>> => {
      if (!env.useMockApi) {
        try {
          const response = await purchaseMembershipApi({
            planId: Number(planId),
            paymentMethod: 'VIETQR',
          })
          const plan = plans.find((p) => p.id === planId)
          const mappedOrder = mapOrderDtoToUi({
            id: response.orderId,
            orderCode: response.orderCode,
            transferContent: response.orderCode,
            orderType: 'MEMBERSHIP',
            itemId: response.membershipId,
            itemName: plan?.name ?? 'Gói thành viên',
            itemSubtitle: `${formatDateVn(response.startDate)} – ${formatDateVn(response.endDate)}`,
            amount: response.amount,
            status: response.status === 'PENDING_PAYMENT' ? 'PENDING' : response.status,
            createdAt: new Date().toISOString(),
            expiresAt: response.expiresAt,
          })
          setOrders((prev) => [mappedOrder, ...prev.filter((o) => o.id !== mappedOrder.id)])
          return { ok: true, data: mappedOrder }
        } catch (error) {
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể tạo đơn mua gói thành viên.'),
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
          error: `Vượt trần 180 ngày (BR-10). Bạn chỉ có thể mua thêm tối đa ${preview.maxAllowedDays} ngày.`,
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
        itemSubtitle: `Tự tập hạ tầng · ${formatDateVn(preview.startDateIso)} – ${formatDateVn(preview.endDateIso)}`,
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
    [getMembershipCheckoutPreview, orderSeq, orders, plans],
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
        return `Bạn đã có lớp "${sameSport.className}" cùng môn ${target.sportName} (BR-9).`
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
          return `Lịch học bị trùng giờ với lớp "${existing.className}" (${existing.scheduleRuleLabel}) (BR-2).`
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
          const response = await createEnrollmentApi({
            classId: Number(classId),
            paymentMethod: 'VIETQR',
          })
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
    async (orderId: string): Promise<ActionResult> => {
      const target = ordersRef.current.find((o) => o.id === orderId)
      if (!target || target.status !== ORDER_STATUS.Pending) {
        return { ok: false, error: 'Đơn không còn ở trạng thái Chờ thanh toán.' }
      }

      if (!env.useMockApi) {
        if (target.orderType === ORDER_TYPE.ClassEnrollment) {
          if (!target.enrollmentId) {
            return {
              ok: false,
              error: 'Không tìm thấy mã đăng ký lớp để hủy đơn. Đơn sẽ tự hủy sau 15 phút.',
            }
          }
          try {
            await cancelEnrollmentApi(target.enrollmentId, 'Học viên hủy đơn chờ thanh toán')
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

        // Membership / Transfer-diff orders do not have an enrollmentId; wait for Payments cancel endpoint
        if (!env.useMockPayments) {
          return {
            ok: false,
            error:
              'Tính năng hủy đơn mua gói đang chờ API từ module Thanh toán. Đơn sẽ tự hủy sau 15 phút.',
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
    async (enrollmentId: string): Promise<ActionResult> => {
      if (!env.useMockApi) {
        try {
          await cancelEnrollmentApi(enrollmentId, 'Học viên tự hủy trước khai giảng')
          await refreshPortalData()
          return { ok: true }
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
        return { ok: false, error: 'Lớp đã khai giảng, không thể hủy đăng ký (FR-2.12).' }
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
      return { ok: true }
    },
    [enrollments, refreshPortalData],
  )

  const chooseCancelledClassRefund = useCallback(
    async (noticeId: string): Promise<ActionResult> => {
      if (!env.useMockApi) {
        try {
          await submitCancelledClassChoiceApi(noticeId, { choice: 'REFUND' })
          await refreshPortalData()
          return { ok: true }
        } catch (error) {
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể gửi yêu cầu hoàn tiền.'),
          }
        }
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
      return { ok: true }
    },
    [cancelledChoices, refreshPortalData],
  )

  const chooseCancelledClassTransfer = useCallback(
    async (
      noticeId: string,
      targetClassId: string,
    ): Promise<ActionResult<{ order?: PaymentOrder }>> => {
      if (!env.useMockApi) {
        try {
          const response = await submitCancelledClassChoiceApi(noticeId, {
            choice: 'TRANSFER',
            targetClassId: Number(targetClassId),
          })
          if (response.orderId) {
            const mappedOrder = mapOrderDtoToUi({
              id: response.orderId,
              orderCode: response.orderCode ?? `DH-${response.orderId}`,
              transferContent: response.orderCode ?? `DH-${response.orderId}`,
              orderType: 'CLASS_TRANSFER_DIFF',
              itemId: response.classId,
              itemName: `Chênh lệch chuyển lớp → ${response.className}`,
              itemSubtitle: 'Bù chênh lệch học phí chuyển lớp',
              amount: response.amount ?? response.priceDiff ?? 0,
              status: 'PENDING',
              createdAt: new Date().toISOString(),
              expiresAt: response.expiresAt ?? new Date(Date.now() + ORDER_TTL_MS).toISOString(),
            })
            setOrders((prev) => [mappedOrder, ...prev.filter((o) => o.id !== mappedOrder.id)])
            return { ok: true, data: { order: mappedOrder } }
          }
          await refreshPortalData()
          return { ok: true, data: {} }
        } catch (error) {
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể chuyển sang lớp đã chọn.'),
          }
        }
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

      const diffAmount = targetClass.priceVnd - notice.paidAmountVnd
      if (diffAmount <= 0) {
        activateClassEnrollment(targetClass, notice.paidAmountVnd)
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
        return { ok: true, data: {} }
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
      return { ok: true, data: { order: diffOrder } }
    },
    [
      activateClassEnrollment,
      cancelledChoices,
      openClasses,
      orderSeq,
      refreshPortalData,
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
        const dto = await getOrderDetailApi(orderId)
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
        const result = await downloadInvoicePdfApi(receiptId)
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
            periodLabel: `${formatDateVn(preview.startDateIso)} – ${formatDateVn(preview.endDateIso)}`,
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
        try {
          const dto = await createSupportTicketApi({
            category: mapUiCategoryToApiCode(input.category),
            title: input.title.trim(),
            content: input.content.trim(),
            roomId: input.roomId ? Number(input.roomId) : undefined,
            equipmentId: input.equipmentId ? Number(input.equipmentId) : undefined,
          })
          const mapped = mapSupportTicketDtoToUi(dto)
          setTickets((prev) => [mapped, ...prev])
          return { ok: true, data: mapped }
        } catch (error) {
          return {
            ok: false,
            error: toErrorMessage(error, 'Không thể gửi phiếu hỗ trợ.'),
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
      membershipHistory,
      membershipSummary,
      openClasses,
      enrollments,
      sessions,
      cancelledChoices,
      orders,
      receipts,
      tickets,
      isLoadingPortalData,
      portalDataError,
      refreshPortalData,
      getMembershipCheckoutPreview,
      createMembershipOrder,
      bookClass,
      cancelPendingOrder,
      cancelPaidEnrollment,
      chooseCancelledClassRefund,
      chooseCancelledClassTransfer,
      refreshOrderStatus,
      downloadReceiptPdf,
      simulateOrderPaid,
      simulateOrderExpired,
      simulateOrderAnomaly,
      createSupportTicket,
    }),
    [
      plans,
      membershipHistory,
      membershipSummary,
      openClasses,
      enrollments,
      sessions,
      cancelledChoices,
      orders,
      receipts,
      tickets,
      isLoadingPortalData,
      portalDataError,
      refreshPortalData,
      getMembershipCheckoutPreview,
      createMembershipOrder,
      bookClass,
      cancelPendingOrder,
      cancelPaidEnrollment,
      chooseCancelledClassRefund,
      chooseCancelledClassTransfer,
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
