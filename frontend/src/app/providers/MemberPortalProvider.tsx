import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  MEMBERSHIP_STATUS,
  type MembershipCheckoutPreview,
  type MembershipHistoryItem,
  type MembershipSummary,
} from '@/features/membership/types/membership.types'
import {
  ORDER_STATUS,
  ORDER_TYPE,
  RECEIPT_STATUS,
  type PaymentOrder,
  type ReceiptRecord,
} from '@/features/payments/types/payment.types'
import type {
  MemberClassSession,
  MemberEnrollment,
  OpenClassItem,
} from '@/features/scheduling/types/scheduling.types'
import {
  TICKET_STATUS,
  type CreateSupportTicketInput,
  type SupportTicket,
} from '@/features/support/types/support.types'
import { useAuth } from '@/hooks/useAuth'
import { USER_ROLE } from '@/features/auth/types/auth.types'
import { env } from '@/config/env'
import { mockRequest } from '@/lib/http/mockRequest'
import { readStoredSession } from '@/lib/http/sessionStorage'
import { useManagementQuery } from '@/hooks/useManagementQuery'
import { Button } from '@/components/ui/Button'
import { ApiError } from '@/lib/http/httpClient'
import { createPortalSeed } from '@/lib/mock/memberPortalSeed'
import type { PortalSnapshot, PortalState } from '@/lib/mock/portalState'

const MEMBERSHIP_CAP_DAYS = 180
const ORDER_TTL_MS = 15 * 60 * 1000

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

export function MemberPortalProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => ({ ...createPortalSeed(true), revision: 0 }))
  return <MemberPortalState initial={initial}>{children}</MemberPortalState>
}

export function MockMemberPortalProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const token = session?.user.role === USER_ROLE.Member ? session.accessToken : undefined
  const load = useCallback(() => mockRequest<PortalSnapshot>('portal/get', undefined, Boolean(token)), [token])
  const result = useManagementQuery(load)
  if (!result.value) {
    return <div className="p-6">
      {result.pending ? <p role="status">Đang tải dữ liệu…</p> : <>
        <p role="alert">{result.error}</p>
        <Button onClick={result.reload}>Thử lại</Button>
      </>}
    </div>
  }
  return <MemberPortalState key={token ?? 'public'} initial={result.value} onConflictReload={result.reload}>{children}</MemberPortalState>
}

function MemberPortalState({ initial, children, onConflictReload }: {
  initial: PortalSnapshot
  children: ReactNode
  onConflictReload?: () => void
}) {
  const { session } = useAuth()
  const token = session?.user.role === USER_ROLE.Member ? session.accessToken : undefined
  const [plans] = useState(initial.plans)
  const [membershipHistory, setMembershipHistory] = useState(initial.membershipHistory)
  const [openClasses, setOpenClasses] = useState(initial.classes)
  const [enrollments, setEnrollments] = useState(initial.enrollments)
  const [sessions, setSessions] = useState(initial.sessions)
  const [cancelledChoices, setCancelledChoices] = useState(initial.cancelledChoices)
  const [orders, setOrders] = useState(initial.orders)
  const [receipts, setReceipts] = useState(initial.receipts)
  const [tickets, setTickets] = useState(initial.tickets)
  const [orderSeq, setOrderSeq] = useState(initial.orderSeq)
  const [ticketSeq, setTicketSeq] = useState(initial.ticketSeq)
  const saved = useRef(serializedPortal(initial))
  const revision = useRef(initial.revision)
  const conflicted = useRef(false)
  const queue = useRef(Promise.resolve())
  const [persistError, setPersistError] = useState<{ message: string; conflict?: boolean }>()
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!env.useMockAuth || !token) return
    const state = { membershipHistory, enrollments, sessions, cancelledChoices, orders, receipts, tickets, orderSeq, ticketSeq }
    const key = serializedPortal(state)
    queue.current = queue.current.then(async () => {
      if (conflicted.current || saved.current === key || readStoredSession()?.accessToken !== token) return
      try {
        const result = await mockRequest<{ revision: number }>('portal/save', {
          state, expected: revision.current,
        })
        revision.current = result.revision
        saved.current = key
        setPersistError(undefined)
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          conflicted.current = true
          setPersistError({ message: 'Dữ liệu đã thay đổi ở phiên khác. Tải lại sẽ bỏ các thay đổi chưa lưu.', conflict: true })
        } else {
          setPersistError({ message: 'Không lưu được dữ liệu mô phỏng.' })
        }
      }
    })
  }, [token, membershipHistory, enrollments, sessions, cancelledChoices, orders, receipts, tickets, orderSeq, ticketSeq, retry])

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
    (planId: string): ActionResult<PaymentOrder> => {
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
    [getMembershipCheckoutPreview, orderSeq, orders],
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
    (classId: string): ActionResult<{ order?: PaymentOrder; freeEnrolled?: boolean }> => {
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
    [activateClassEnrollment, openClasses, orderSeq, orders, validateClassEligibility],
  )

  const cancelPendingOrder = useCallback(
    (orderId: string): ActionResult => {
      const target = orders.find((o) => o.id === orderId)
      if (!target || target.status !== ORDER_STATUS.Pending) {
        return { ok: false, error: 'Đơn không còn ở trạng thái Chờ thanh toán.' }
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: ORDER_STATUS.Cancelled } : o)),
      )
      return { ok: true }
    },
    [orders],
  )

  const cancelPaidEnrollment = useCallback(
    (enrollmentId: string): ActionResult => {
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
    [enrollments],
  )

  const chooseCancelledClassRefund = useCallback(
    (noticeId: string): ActionResult => {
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
    [cancelledChoices],
  )

  const chooseCancelledClassTransfer = useCallback(
    (noticeId: string, targetClassId: string): ActionResult<{ order?: PaymentOrder }> => {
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
      validateClassEligibility,
    ],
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
        memberCode: session?.user.memberCode ?? '',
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
    (input: CreateSupportTicketInput): SupportTicket => {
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
      return created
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
      getMembershipCheckoutPreview,
      createMembershipOrder,
      bookClass,
      cancelPendingOrder,
      cancelPaidEnrollment,
      chooseCancelledClassRefund,
      chooseCancelledClassTransfer,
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
      getMembershipCheckoutPreview,
      createMembershipOrder,
      bookClass,
      cancelPendingOrder,
      cancelPaidEnrollment,
      chooseCancelledClassRefund,
      chooseCancelledClassTransfer,
      simulateOrderPaid,
      simulateOrderExpired,
      simulateOrderAnomaly,
      createSupportTicket,
    ],
  )

  return <MemberPortalContext.Provider value={value}>
    {persistError && <div role="alert" className="p-3">
      {persistError.message}{' '}
      {persistError.conflict
        ? <Button onClick={onConflictReload}>Tải lại dữ liệu</Button>
        : <Button onClick={() => setRetry((next) => next + 1)}>Thử lại</Button>}
    </div>}
    {children}
  </MemberPortalContext.Provider>
}


function serializedPortal(state: PortalState) {
  const { membershipHistory, enrollments, sessions, cancelledChoices, orders, receipts, tickets, orderSeq, ticketSeq } = state
  return JSON.stringify({ membershipHistory, enrollments, sessions, cancelledChoices, orders, receipts, tickets, orderSeq, ticketSeq })
}
