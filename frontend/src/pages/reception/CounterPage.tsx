import { returnToList } from '@/hooks/useListState'
import { vietQrBankName } from '@/features/payments/vietQrBank'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { motion } from 'motion/react'
import { VietQrFrame } from '@/components/domain/VietQrFrame'
import { QRCodeSVG } from 'qrcode.react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { AccountActionDialog } from '@/components/management/AccountActionDialog'
import { ConfirmDestructiveModal } from '@/components/feedback/ConfirmDestructiveModal'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { ManagementPagination } from '@/components/management/ManagementTable'
import { managementControl } from '@/components/management/managementPresentation'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { DetailPanelSkeleton, ListRowsSkeleton } from '@/components/ui/Skeleton'
import { reportAccessDenied } from '@/config/portalAccess'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  adjustMembershipDaysApi,
  createCheckInApi,
  getManagedMember,
  listManagedMembers,
  listMemberCheckIns,
  lockManagedMember,
  type CheckInResultDto,
  type ManagedMemberDetailDto,
  type MemberDirectoryItem,
} from '@/features/members/api/memberManagementApi'
import { MemberProfileDialog } from '@/features/members/components/MemberProfileDialog'
import { getPublicMembershipPlansApi } from '@/features/membership/api/membershipApi'
import { CounterPlanSale } from '@/features/membership/components/CounterPlanSale'
import {
  ADJUST_DAYS_MAX,
  ADJUST_DAYS_MIN,
  ADJUST_REASON_MAX,
  ADJUST_REASON_MIN,
  loadMembershipChainEnd,
  type MembershipChainEnd,
  remainingDaysFromToday,
} from '@/features/membership/utils/membershipChain'
import { cancelMembershipOrderApi, createOrderQrApi } from '@/features/payments/api/paymentsApi'
import { getReceptionOrderDetailApi, getReceptionOrdersApi } from '@/features/payments/api/receptionBillingApi'
import { CashCollectionModal } from '@/features/payments/components/CashCollectionModal'
import { useOrderCountdown } from '@/features/payments/hooks/useOrderCountdown'
import type { ReceptionOrderDto } from '@/features/payments/types/receptionBilling.types'
import { cancelEnrollmentApi, createEnrollmentApi, getPublicClassesApi } from '@/features/scheduling/api/schedulingApi'
import { EnrollmentClassSummary, type EnrollmentClassOption } from '@/features/scheduling/components/EnrollmentClassSummary'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { ApiError } from '@/lib/http/httpClient'
import { formatVnd } from '@/utils/currency'
import { addDaysIso, formatDateTimeVn, formatDateVn } from '@/utils/date'
import { stripRuleCodes } from '@/utils/uiCopy'
import {
  ACCOUNT_STATUS_META,
  getEnumMeta,
  MEMBERSHIP_STATUS_META,
  ORDER_STATUS_META,
  PAYMENT_METHOD_META,
} from '@/utils/enumLabels'
import { DeskRegistrationForm } from './DeskRegistrationForm'
import { Select } from '@/components/ui/Select'

interface CounterProps {
  onNavigate: (path: string) => void
  onLoggedOut: (reason: LogoutReason) => void
}
const panel = 'grid min-w-0 gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md'
const recessedControl = `${managementControl} border-white/[0.09] bg-[#0b0d12]`
const errorText = (err: unknown) => err instanceof Error ? stripRuleCodes(err.message) : 'Chưa thể hoàn tất thao tác.'

const ADJUSTED_STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'đang hiệu lực',
  PENDING_START: 'chờ hiệu lực',
}

/**
 * Describes the membership the server adjusted, from the response only. The response may carry an empty plan name (the
 * backend does not load the plan of a queued membership); the name is then resolved from the plan id of the SAME response,
 * and when that fails the message is generic. The plan of the membership shown on the desk is never used as a stand-in.
 */
function adjustedMembershipLabel(updated: { status: string }, planName: string | undefined): string {
  const status = ADJUSTED_STATUS_LABEL[updated.status] ?? 'cuối chuỗi'
  return planName ? `gói ${planName} (${status})` : `gói cuối chuỗi (${status})`
}

async function resolveAdjustedPlanName(updated: { planId?: number; planName?: string }): Promise<string | undefined> {
  const direct = updated.planName?.trim()
  if (direct) return direct
  if (!updated.planId) return undefined
  try {
    const plans = await getPublicMembershipPlansApi()
    return plans.find((plan) => String(plan.id) === String(updated.planId))?.name.trim() || undefined
  } catch {
    return undefined
  }
}

export function CounterPage({ onNavigate, onLoggedOut }: CounterProps) {
  const { hasPermission } = usePortalPermissionCheck()
  const canView = hasPermission('member.view')
  const canRegister = hasPermission('member.register')
  const canCheckIn = hasPermission('checkin.create')
  const canAdjustMembership = hasPermission('membership.adjust')
  const canSell = hasPermission('membership.sell')
  const canEnroll = hasPermission('enrollment.create')
  const canChangeEmail = hasPermission('member.change_email')
  const canEditProfile = hasPermission('member.edit')
  const canLock = hasPermission('member.lock')
  const canQr = hasPermission('payment.qr')
  const canCash = hasPermission('payment.cash')
  const [registration, setRegistration] = useState(() => location.search.includes('register=1'))
  const registering = canRegister && (registration || !canView)
  const [member, setMember] = useState<MemberDirectoryItem>()
  const [memberDetail, setMemberDetail] = useState<ManagedMemberDetailDto>()
  const [now] = useState(() => Date.now())
  const [detailTick, setDetailTick] = useState(0)
  const [checkingIn, setCheckingIn] = useState(false)
  const [recentVisit, setRecentVisit] = useState<{ memberId: number; message: string }>()
  const [lastCheckIn, setLastCheckIn] = useState<CheckInResultDto>()
  const [profileDialog, setProfileDialog] = useState<'profile' | 'email'>()
  const [lockOpen, setLockOpen] = useState(false)
  const [checkInStats, setCheckInStats] = useState<{ total: number; last?: string }>()
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustDays, setAdjustDays] = useState('7')
  const [adjustReason, setAdjustReason] = useState('')
  const [adjusting, setAdjusting] = useState(false)
  const [adjustError, setAdjustError] = useState('')
  // Hạn hiện tại của gói cuối chuỗi (kể cả PENDING_START cuối) suy ra từ bản xem trước; chỉ để thông tin, tải lại mỗi lần mở hộp thoại.
  const [chainEnd, setChainEnd] = useState<
    { state: 'loading' } | ({ state: 'ready' } & MembershipChainEnd) | { state: 'unavailable' }
  >({ state: 'loading' })
  const [chainTick, setChainTick] = useState(0)
  const [search, setSearch] = useState('')
  const [lookupResults, setMatches] = useState<Awaited<ReturnType<typeof listManagedMembers>>>()
  const [lastQuery, setLastQuery] = useState('')
  const matches = search.trim() === lastQuery.trim() ? lookupResults : undefined
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [selectedKind, setKind] = useState('plan')
  const kind = canSell && (selectedKind === 'plan' || !canEnroll) ? 'plan' : 'class'
  const [method, setMethod] = useState<'VIETQR' | 'CASH'>('VIETQR')
  const paymentMethod = canCash && (method === 'CASH' || !canQr) ? 'CASH' : 'VIETQR'
  const [products, setProducts] = useState<EnrollmentClassOption[]>([])
  const [productId, setProductId] = useState('')
  const [attempt, setAttempt] = useState(0)
  const product = products.find(item => String(item.id) === productId)
  const free = kind === 'class' && product?.price === 0
  const alreadyEnrolled = (id: number) => memberDetail?.activeClasses.some(c => c.id === id)
  const unavailable = !memberDetail || memberDetail.id !== member?.id || (product && alreadyEnrolled(product.id))
  const full = kind === 'class' && product?.seatsLeft !== undefined && product.seatsLeft <= 0
  // The server's answer for one class and member, and any order that is still waiting for money.
  const [rejection, setRejection] = useState<{ classId: number; message: string }>()
  const [pendingOrders, setPendingOrders] = useState<ReceptionOrderDto[]>([])
  const submitting = useRef(false)
  const resetOutcome = () => { setRejection(undefined); setPendingOrders([]) }

  useEffect(() => {
    if (!member || !canView) return
    const controller = new AbortController()
    void getManagedMember(member.id, controller.signal)
      .then((detail) => {
        if (!controller.signal.aborted) setMemberDetail(detail)
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(errorText(err))
      })
    return () => controller.abort()
  }, [member, canView, detailTick])

  useEffect(() => {
    // Preview is allowed for membership.sell only (server); without it the chain end stays unavailable.
    if (!adjustOpen || !member || !canSell) return
    const controller = new AbortController()
    loadMembershipChainEnd(member.id, controller.signal)
      .then(end => { if (!controller.signal.aborted) setChainEnd({ state: 'ready', ...end }) })
      .catch(() => { if (!controller.signal.aborted) setChainEnd({ state: 'unavailable' }) })
    return () => controller.abort()
  }, [adjustOpen, member, canSell, chainTick])

  useEffect(() => {
    if (!member || !canView) return
    const controller = new AbortController()
    void listMemberCheckIns(member.id, 1, controller.signal)
      .then(page => { if (!controller.signal.aborted) setCheckInStats({ total: page.totalCount, last: page.items[0]?.checkedInAt }) })
      .catch(() => { if (!controller.signal.aborted) setCheckInStats(undefined) })
    return () => controller.abort()
  }, [member, canView, lastCheckIn])

  useEffect(() => {
    if (!member || !canEnroll || kind !== 'class') return
    const controller = new AbortController()
    async function load() {
      const items: EnrollmentClassOption[] = []
      for (let page = 1; ; page++) {
        const result = await getPublicClassesApi({ page, pageSize: 50 }, controller.signal)
        items.push(...result.items)
        if (!result.items.length || items.length >= result.totalCount) return items
      }
    }
    void load().then(rows => { if (!controller.signal.aborted) setProducts(rows) })
      .catch(err => { if (!controller.signal.aborted) setError(errorText(err)) })
    return () => controller.abort()
  }, [kind, member, attempt, canEnroll])

  async function lookup(query: string, page = 1) {
    if (busy || !canView || !query.trim()) return
    setBusy(true)
    setError('')
    setMatches(undefined)
    setLastQuery(query)
    try {
      setMatches(await listManagedMembers({ search: query, page }))
    } catch (err) {
      if (!reportAccessDenied(err)) setError(errorText(err))
    } finally { setBusy(false) }
  }

  async function placeOrder(event: FormEvent) {
    event.preventDefault()
    if (submitting.current || busy || !product || unavailable || full || !member || kind !== 'class' ||
      !canEnroll || !(free || canQr || canCash)) return
    // A ref closes the gap before the disabled state renders.
    submitting.current = true
    setBusy(true)
    setError('')
    setNotice('')
    resetOutcome()
    try {
      const result = await createEnrollmentApi({ memberId: member.id, classId: product.id, paymentMethod: free ? undefined : paymentMethod })
      if (!result.orderId) {
        setProductId('')
        setDetailTick(t => t + 1)
        setNotice('Đã đăng ký lớp miễn phí cho ' + member.fullName + '.')
        setAttempt(value => value + 1)
        return
      }
      const params = new URLSearchParams({ orderId: String(result.orderId) })
      if (paymentMethod === 'VIETQR') {
        try { await createOrderQrApi(result.orderId) }
        catch { params.set('qrFailed', '1') }
      }
      onNavigate(ROUTES.RECEPTION.ORDERS + '?' + params)
    } catch (err) {
      await explainEnrollmentFailure(err, member.id, product.id)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  async function explainEnrollmentFailure(err: unknown, memberId: number, classId: number) {
    const unknownOutcome = err instanceof ApiError && (err.status === 0 || err.status >= 500)
    if (unknownOutcome) setError('Chưa xác nhận được kết quả đăng ký. Kiểm tra đơn của học viên trước khi gửi lại.')
    else setRejection({ classId, message: errorText(err) })
    // Seats and class status may have changed.
    setAttempt(value => value + 1)
    // The request may have reached the server, or an earlier order may still be open.
    if (!(canQr || canCash) || !(unknownOutcome || (err instanceof ApiError && err.status === 409))) return
    try {
      const page = await getReceptionOrdersApi({ memberId: String(memberId), status: 'PENDING', orderType: 'CLASS_ENROLLMENT' })
      setPendingOrders(page.items)
    } catch {
      // The orders screen remains available; the enrollment error above already explains the failure.
    }
  }

  async function handleOneClickCheckIn(force: boolean) {
    if (!member || !canCheckIn || checkingIn || busy) return
    setCheckingIn(true)
    setError('')
    setNotice('')
    try {
      setLastCheckIn(undefined)
      setRecentVisit(undefined)
      const result = await createCheckInApi(member.id, force)
      setLastCheckIn(result)
      setDetailTick(value => value + 1)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.code === 'RECENT_CHECK_IN') {
        setRecentVisit({ memberId: member.id, message: err.message })
        return
      }
      if (!reportAccessDenied(err)) setError(errorText(err))
    } finally {
      setCheckingIn(false)
    }
  }

  async function handleAdjustDaysSubmit(event: FormEvent) {
    event.preventDefault()
    const targetMembershipId = memberDetail?.currentMembershipId
    if (!targetMembershipId || !canAdjustMembership || adjusting) return
    const days = Number(adjustDays.trim())
    const trimmedReason = adjustReason.trim()
    if (!Number.isInteger(days) || days < ADJUST_DAYS_MIN || days > ADJUST_DAYS_MAX) {
      setAdjustError(`Số ngày cộng bù phải là số nguyên từ ${ADJUST_DAYS_MIN} đến ${ADJUST_DAYS_MAX} ngày.`)
      return
    }
    if (trimmedReason.length < ADJUST_REASON_MIN || trimmedReason.length > ADJUST_REASON_MAX) {
      setAdjustError(`Vui lòng nhập lý do (${ADJUST_REASON_MIN}–${ADJUST_REASON_MAX} ký tự).`)
      return
    }
    if (chainState.state === 'loading') return
    setAdjustError('')
    setAdjusting(true)
    try {
      const updated = await adjustMembershipDaysApi(targetMembershipId, {
        addedDays: days,
        reason: trimmedReason,
      })
      const adjustedPlanName = await resolveAdjustedPlanName(updated)
      setAdjustOpen(false)
      setAdjustDays('7')
      setAdjustReason('')
      setDetailTick((t) => t + 1)
      // The server decides which membership receives the days (the last ACTIVE / PENDING_START one) and answers with it.
      setNotice(
        `Đã cộng bù +${days} ngày vào ${adjustedMembershipLabel(updated, adjustedPlanName)}, hạn mới ${formatDateVn(updated.endDate)}.`,
      )
    } catch (err) {
      if (!reportAccessDenied(err)) setAdjustError(errorText(err))
    } finally {
      setAdjusting(false)
    }
  }

  const memberStatus = memberDetail?.status ?? member?.status ?? ''
  const memberEmail = memberDetail?.email ?? member?.email ?? ''
  const canDeskChangeEmail = canChangeEmail && (memberStatus === 'ACTIVE' || memberStatus === 'PENDING_ACTIVATION')
  const activeMembershipStatus = memberDetail?.membershipStatus ?? member?.membershipStatus ?? 'NONE'
  const activeMembershipEndDate = memberDetail?.membershipEndDate ?? member?.membershipEndDate
  const chainState = canSell ? chainEnd : { state: 'unavailable' as const }
  const currentEndIso = activeMembershipEndDate?.slice(0, 10) ?? null
  // Hạn gói cuối chuỗi chỉ lấy từ bản xem trước. Không bao giờ suy ra từ gói đang hiệu lực: khi bản xem trước
  // thiếu, lỗi, hoặc mâu thuẫn với gói đang hiệu lực (chuỗi cũ hơn gói hiện tại), coi như chưa biết.
  const previewEnd = chainState.state === 'ready' ? chainState : null
  const chainKnown = previewEnd !== null && (!currentEndIso || previewEnd.endDate >= currentEndIso)
  const chainEndIso = chainKnown ? previewEnd.endDate : null
  const chainUnavailable = chainState.state === 'unavailable' || (chainState.state === 'ready' && !chainKnown)
  const pendingDays = Number(adjustDays.trim())
  const validPendingDays = Number.isInteger(pendingDays) && pendingDays >= ADJUST_DAYS_MIN && pendingDays <= ADJUST_DAYS_MAX
  // Chỉ gợi ý trần ngày còn lại từ hạn cuối chuỗi của bản xem trước. Kết quả cộng bù do máy chủ quyết định và trả về sau khi lưu.
  const adjustExceedsCap = validPendingDays && chainEndIso !== null && previewEnd !== null
    && remainingDaysFromToday(addDaysIso(chainEndIso, pendingDays)) > previewEnd.maxRemainingDays
  const canAdjustCurrentMembership =
    canAdjustMembership &&
    Boolean(memberDetail?.currentMembershipId) &&
    (activeMembershipStatus === 'ACTIVE' || activeMembershipStatus === 'PENDING_START')

  return <ReceptionPortalLayout title={registering && !member ? 'Đăng Ký Học Viên Mới' : 'Tra Cứu Học Viên'} activeNav="counter"
    onNavigate={onNavigate} onLoggedOut={onLoggedOut}>
    <section className="grid min-w-0 grid-cols-1 gap-5">
      {!member && (
        <div className="inline-flex w-fit items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0e0e12]/90 p-1 backdrop-blur-md">
          {canView && (
            <button
              type="button"
              disabled={busy}
              onClick={() => { setRegistration(false); setError('') }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 font-sans text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                !registering
                  ? 'bg-brand-orange text-text-inverse'
                  : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
              }`}
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Tìm học viên
            </button>
          )}
          {canRegister && (
            <button
              type="button"
              disabled={busy}
              onClick={() => { setRegistration(true); setError('') }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-2 font-sans text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                registering
                  ? 'bg-brand-orange text-text-inverse'
                  : 'text-text-secondary hover:bg-white/[0.04] hover:text-text-primary'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Thêm học viên
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-status-danger">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {member ? (
        <motion.div
          key={`member-${member.id}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className={panel}
        >
          <div className="grid min-w-0 grid-cols-1 gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 grow basis-60 space-y-1">
                <h2 className="flex flex-wrap items-baseline gap-x-2 font-display text-[18px] font-bold tracking-[-0.01em] text-text-primary">
                  <span>{member.fullName}</span>
                  <span className="whitespace-nowrap font-sans text-base font-semibold tabular-nums text-brand-orange">
                    · {member.memberCode}
                  </span>
                </h2>
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-secondary">
                  <span className="break-all">{memberEmail}</span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    {getEnumMeta(ACCOUNT_STATUS_META, memberStatus || member.status).label}
                  </span>
                </p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-text-secondary">
                  <span className="whitespace-nowrap">Gói thành viên:</span>
                  <strong className="whitespace-nowrap text-text-primary">
                    {activeMembershipStatus === 'NONE'
                      ? 'Chưa có gói'
                      : getEnumMeta(MEMBERSHIP_STATUS_META, activeMembershipStatus, activeMembershipStatus).label}
                  </strong>
                  {activeMembershipEndDate && (
                    <span className="whitespace-nowrap tabular-nums">
                      · Đã thanh toán đến {formatDateVn(activeMembershipEndDate)}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                {canCheckIn && memberStatus !== 'LOCKED' && (
                  <Button
                    type="button"
                    variant="primary"
                    className="whitespace-nowrap"
                    disabled={busy || checkingIn}
                    isLoading={checkingIn}
                    loadingText="Đang check-in…"
                    onClick={() => void handleOneClickCheckIn(false)}
                  >
                    Check-in vào phòng
                  </Button>
                )}
                {canAdjustCurrentMembership && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="whitespace-nowrap"
                    disabled={busy || adjusting}
                    onClick={() => {
                      setAdjustError('')
                      setChainEnd({ state: 'loading' })
                      setAdjustOpen(true)
                    }}
                  >
                    Cộng bù ngày gói
                  </Button>
                )}
                {canDeskChangeEmail && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="whitespace-nowrap"
                    disabled={busy}
                    onClick={() => setProfileDialog('email')}
                  >
                    Đổi Email hộ
                  </Button>
                )}
                {canEditProfile && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="whitespace-nowrap"
                    disabled={busy}
                    onClick={() => setProfileDialog('profile')}
                  >
                    Sửa hồ sơ
                  </Button>
                )}
                {canLock && memberStatus === 'ACTIVE' && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="whitespace-nowrap"
                    disabled={busy}
                    onClick={() => setLockOpen(true)}
                  >
                    Khóa tài khoản
                  </Button>
                )}
                <Button
                  disabled={busy || checkingIn}
                  variant="secondary"
                  className="whitespace-nowrap"
                  onClick={() => {
                    setMethod('VIETQR'); setRecentVisit(undefined); setMember(undefined); setMemberDetail(undefined); setCheckInStats(undefined); setLastCheckIn(undefined); setRegistration(false); setNotice(''); setError(''); setProducts([]); setProductId(''); resetOutcome()
                  }}
                >
                  Chọn học viên khác
                </Button>
              </div>
            </div>
            {memberStatus !== 'LOCKED' && recentVisit && recentVisit.memberId === member.id && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 p-4">
                <p className="grow">{recentVisit.message} Ghi thêm một lượt vào?</p>
                <Button variant="secondary" onClick={() => setRecentVisit(undefined)}>Hủy</Button>
                <Button variant="primary" disabled={checkingIn || busy} onClick={() => void handleOneClickCheckIn(true)}>Ghi thêm</Button>
              </div>
            )}
            {lastCheckIn && lastCheckIn.memberId === member.id && (
              <InlineBanner
                variant="success"
                title={`Check-in thành công · ${lastCheckIn.memberName}`}
                description={`Ghi nhận lúc ${formatDateTimeVn(lastCheckIn.checkedInAt)}${lastCheckIn.expiresOn ? ` · Gói hết hạn ${formatDateVn(lastCheckIn.expiresOn)}` : ''}.`}
              />
            )}
            {canView && (
              <div className="grid gap-3 md:grid-cols-2">
                <section aria-label="Lớp đang học" className="min-w-0 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
                  <h3 className="text-sm font-semibold text-text-primary">Lớp đang học</h3>
                  {!memberDetail ? (
                    <p className="mt-1 text-sm text-text-secondary">Đang tải…</p>
                  ) : memberDetail.activeClasses.length ? (
                    <ul className="mt-1 list-disc pl-5 text-sm text-text-primary">
                      {memberDetail.activeClasses.map(item => (
                        <li key={item.id} className="wrap-break-word">{item.name}
                          {hasPermission('enrollment.cancel') && item.firstStart && Date.parse(item.firstStart) > now && (
                            <button type="button" data-testid={`cancel-enrollment-${item.enrollmentId}`} className="ml-2 text-status-danger underline" disabled={busy}
                              onClick={async () => {
                                const policy = item.refundDeadline
                                  ? 'Được hoàn 100% giá trị được công nhận nếu hủy chậm nhất ' + formatDateTimeVn(item.refundDeadline) + '. Sau đó không hoàn.'
                                  : 'Lớp miễn phí.'
                                if (!window.confirm('Hủy đăng ký ' + item.name + ' cho ' + member.fullName + '?\n' + policy)) return
                                setBusy(true)
                                setError('')
                                try {
                                  const result = await cancelEnrollmentApi(item.enrollmentId, 'Lễ tân hủy theo yêu cầu học viên')
                                  setNotice(result.status === 'AWAITING_REFUND' ? 'Đã hủy, chờ hoàn tiền.' : 'Đã hủy đăng ký.')
                                  setDetailTick(t => t + 1)
                                  setProductId('')
                                } catch (err) { setError(errorText(err)) }
                                finally { setBusy(false) }
                              }}>Hủy đăng ký</button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-sm text-text-secondary">Chưa có lớp đang học.</p>
                  )}
                </section>
                <section aria-label="Thống kê check-in" className="min-w-0 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
                  <h3 className="text-sm font-semibold text-text-primary">Thống kê check-in</h3>
                  {!checkInStats ? (
                    <p className="mt-1 text-sm text-text-secondary">Đang tải…</p>
                  ) : (
                    <dl className="mt-1 grid gap-1 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-text-muted">Tổng lượt vào</dt>
                        <dd className="tabular-nums text-text-primary">{checkInStats.total}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-text-muted">Lần vào gần nhất</dt>
                        <dd className="tabular-nums text-text-primary">
                          {checkInStats.last ? formatDateTimeVn(checkInStats.last) : 'Chưa có'}
                        </dd>
                      </div>
                    </dl>
                  )}
                </section>
              </div>
            )}
            {profileDialog && (
              <MemberProfileDialog
                member={{
                  id: member.id,
                  fullName: member.fullName,
                  email: memberEmail,
                  memberCode: member.memberCode,
                  phone: member.phone ?? undefined,
                  status: memberStatus || member.status,
                }}
                initialChangeEmail={profileDialog === 'email'}
                onSaved={() => setDetailTick(value => value + 1)}
                onClose={() => setProfileDialog(undefined)}
              />
            )}
            {lockOpen && (
              <AccountActionDialog
                action="lock"
                accountName={member.fullName}
                onConfirm={async reason => {
                  await lockManagedMember(member.id, reason)
                  setLockOpen(false)
                  setRecentVisit(undefined)
                  setMember(current => current && { ...current, status: 'LOCKED' })
                  setMemberDetail(current => current && { ...current, status: 'LOCKED' })
                  setDetailTick(value => value + 1)
                  setNotice(`Đã khóa tài khoản ${member.fullName}.`)
                }}
                onClose={() => setLockOpen(false)}
              />
            )}
            {adjustOpen && memberDetail?.currentMembershipId && (
              <ManagementDialog
                title="Cộng bù ngày gói thành viên"
                onClose={() => { if (!adjusting) setAdjustOpen(false) }}
                compact
              >
                <form onSubmit={(e) => void handleAdjustDaysSubmit(e)} className="grid gap-4">
                  <p className="text-sm text-text-secondary">
                    Học viên: <strong className="text-text-primary">{member.fullName}</strong> (
                    <span className="whitespace-nowrap tabular-nums">{member.memberCode}</span>)
                  </p>
                  <dl data-testid="adjust-chain-summary" className="grid gap-1 rounded-lg border border-white/[0.08] bg-[#0b0d12] p-3 text-sm tabular-nums">
                    <div className="flex flex-wrap justify-between gap-2">
                      <dt className="text-text-secondary">Hạn sử dụng đã thanh toán</dt>
                      <dd data-testid="adjust-chain-end">
                        {chainState.state === 'loading'
                          ? 'Đang tải…'
                          : chainUnavailable
                            ? 'Chưa xác định được'
                            : formatDateVn(chainEndIso)}
                      </dd>
                    </div>
                    {chainUnavailable && activeMembershipEndDate && (
                      <div className="flex flex-wrap justify-between gap-2">
                        <dt className="text-text-secondary">Hạn ghi nhận trong hồ sơ</dt>
                        <dd data-testid="adjust-target-end">{formatDateVn(activeMembershipEndDate)}</dd>
                      </div>
                    )}
                  </dl>
                  <p data-testid="adjust-target-note" className="text-xs text-text-secondary">
                    Số ngày được cộng vào gói cuối cùng của chuỗi (đang hiệu lực hoặc chờ hiệu lực); hệ thống tự xác định gói này.
                    Các gói trước đó giữ nguyên, gói chờ thanh toán phía sau (nếu có) dời theo cùng số ngày.
                  </p>
                  {chainUnavailable && (
                    <p role="status" className="text-xs text-status-warning">
                      {canSell
                        ? 'Chưa xác định được hạn gói cuối chuỗi. Bạn vẫn có thể cộng bù; hệ thống vẫn áp dụng cho gói cuối chuỗi và báo kết quả sau khi lưu. '
                        : 'Tài khoản không có quyền xem trước gói nên chưa xác định được hạn gói cuối chuỗi. Bạn vẫn có thể cộng bù; hệ thống báo kết quả sau khi lưu.'}
                      {canSell && (
                        <button type="button" className="underline" onClick={() => { setChainEnd({ state: 'loading' }); setChainTick(value => value + 1) }}>Thử lại</button>
                      )}
                    </p>
                  )}
                  {adjustExceedsCap && (
                    <p role="status" data-testid="adjust-cap-note" className="text-xs text-text-secondary">
                      Vượt trần {previewEnd?.maxRemainingDays} ngày, cộng bù được phép.
                    </p>
                  )}
                  <label className="grid gap-1 text-sm">
                    <span>Số ngày cộng bù ({ADJUST_DAYS_MIN}–{ADJUST_DAYS_MAX} ngày) *</span>
                    <input
                      type="number"
                      min={ADJUST_DAYS_MIN}
                      max={ADJUST_DAYS_MAX}
                      required
                      disabled={adjusting}
                      value={adjustDays}
                      onChange={(e) => setAdjustDays(e.target.value)}
                      className={recessedControl}
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span>Lý do cộng bù * ({adjustReason.length}/{ADJUST_REASON_MAX})</span>
                    <textarea
                      rows={3}
                      maxLength={ADJUST_REASON_MAX}
                      required
                      disabled={adjusting}
                      value={adjustReason}
                      onChange={(e) => setAdjustReason(e.target.value)}
                      placeholder="Ví dụ: Bù ngày trung tâm bảo trì phòng tập…"
                      className={recessedControl}
                    />
                  </label>
                  {adjustError && (
                    <p role="alert" className="text-xs text-status-danger">
                      {adjustError}
                    </p>
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={adjusting}
                      onClick={() => setAdjustOpen(false)}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      isLoading={adjusting}
                      disabled={chainState.state === 'loading'}
                      loadingText="Đang lưu…"
                    >
                      Xác nhận cộng bù
                    </Button>
                  </div>
                </form>
              </ManagementDialog>
            )}
            {canSell && (activeMembershipStatus === 'NONE' || activeMembershipStatus === 'EXPIRED') && member.status !== 'LOCKED' && (
              <p className="text-sm text-status-warning">{activeMembershipStatus === 'NONE' ? 'Chưa có gói.' : 'Gói đã hết hạn.'} <button type="button" className="underline" onClick={() => {
                setKind('plan')
                document.getElementById('desk-sale')?.scrollIntoView({ block: 'start' })
              }}>Chọn gói tập</button></p>
            )}
            <div id="desk-sale" />
            {(canSell || canEnroll) && memberStatus !== 'LOCKED' && (
              <div className="grid gap-4 border-t border-white/[0.07] pt-4">
                <label className="grid gap-1 text-sm">
                  Loại đơn
                  <Select
                    className={recessedControl}
                    disabled={busy}
                    data-testid="desk-sale-kind"
                    value={kind}
                    onChange={e => {
                      if (e.target.value === kind) return
                      setProducts([]); setProductId(''); setKind(e.target.value); setError(''); setNotice(''); resetOutcome()
                    }}
                  >
                    {canSell && <option value="plan">Gói thành viên</option>}
                    {canEnroll && <option value="class">Đăng ký lớp</option>}
                  </Select>
                </label>
                {kind === 'plan' ? (
                  <CounterPlanSale
                    key={member.id}
                    maxPurchaseDays={memberDetail?.maxPurchaseDays}
                    member={member}
                    hasActiveOrQueued={activeMembershipStatus === 'ACTIVE' || activeMembershipStatus === 'PENDING_START'}
                    canCash={canCash}
                    canQr={canQr}
                    onNavigateToOrder={(orderId, qrFailed) => onNavigate(ROUTES.RECEPTION.ORDERS + '?' + new URLSearchParams(
                      qrFailed ? { orderId: String(orderId), qrFailed: '1' } : { orderId: String(orderId) }))}
                    onSold={() => setDetailTick(value => value + 1)}
                  />
                ) : (
                  <form onSubmit={placeOrder} className="grid gap-4">
                    <label className="grid gap-1 text-sm">
                      Lớp học
                      <Select
                        name="product"
                        data-testid="desk-class"
                        className={recessedControl}
                        value={productId}
                        onChange={e => { setProductId(e.target.value); setError(''); setNotice(''); resetOutcome() }}
                        disabled={busy}
                        required
                      >
                        <option value="" disabled>Chọn từ danh sách</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id} disabled={alreadyEnrolled(p.id)}>
                            {p.name}{alreadyEnrolled(p.id) ? ' · Đã đăng ký' : ''} · {formatVnd(p.price)}{p.seatsLeft !== undefined && p.seatsLeft <= 0 ? ' · Hết chỗ' : ''}
                          </option>
                        ))}
                      </Select>
                    </label>
                    {product && (
                      <EnrollmentClassSummary
                        option={product}
                        rejection={rejection?.classId === product.id ? rejection.message : undefined}
                      />
                    )}
                    {pendingOrders.length > 0 && (
                      <div role="status" className="grid gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
                        <p className="text-sm text-text-secondary">Học viên đang có đơn đăng ký lớp chờ thanh toán.</p>
                        {pendingOrders.map(order => (
                          <Button
                            key={order.id}
                            variant="secondary"
                            disabled={busy}
                            className="justify-start whitespace-nowrap"
                            onClick={() => onNavigate(ROUTES.RECEPTION.ORDERS + '?orderId=' + order.id)}
                          >
                            Mở đơn {order.orderCode} · {formatVnd(order.amount)}
                          </Button>
                        ))}
                      </div>
                    )}
                    {!free && (canQr || canCash) && (
                      <label className="grid gap-1 text-sm">
                        Phương thức thanh toán
                        <Select
                          className={recessedControl}
                          value={paymentMethod}
                          onChange={e => setMethod(e.target.value === 'CASH' ? 'CASH' : 'VIETQR')}
                          disabled={busy}
                        >
                          {canQr && <option value="VIETQR">{PAYMENT_METHOD_META.VIETQR.label}</option>}
                          {canCash && <option value="CASH">{PAYMENT_METHOD_META.CASH.label}</option>}
                        </Select>
                      </label>
                    )}
                    <Button type="submit" disabled={busy || !product || unavailable || full || !(free || canQr || canCash)}>
                      Xác nhận đăng ký
                    </Button>
                  </form>
                )}
              </div>
            )}
          </div>
        </motion.div>
      ) : registering ? (
        <motion.div
          key="desk-register"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className={panel}
        >
          <DeskRegistrationForm initialSearch={search.trim()} busy={busy} setBusy={setBusy} onCreated={created => {
            setMethod('VIETQR')
            setMember(created)
            setNotice('Đã thêm thành viên. Học viên sẽ nhận email hướng dẫn kích hoạt tài khoản.')
          }} />
        </motion.div>
      ) : canView && (
        <motion.div
          key="desk-lookup"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className={panel}
        >
          <div className="grid min-w-0 grid-cols-1 gap-4">
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={event => { event.preventDefault(); void lookup(search.trim()) }}
            >
              <label className="grid min-w-0 flex-1 gap-1.5 text-[13px] font-medium text-text-secondary">
                Tên, mã học viên, email hoặc số điện thoại
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                  />
                  <input
                    data-testid="counter-member-search"
                    className={`${recessedControl} w-full pl-9`}
                    maxLength={100}
                    required
                    placeholder="Nhập tên, mã học viên, email hoặc số điện thoại…"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                  />
                </div>
              </label>
              <Button
                type="submit"
                variant="primary"
                className="min-h-[42px] shrink-0 px-6"
                disabled={busy || !search.trim()}
              >
                Tra cứu
              </Button>
            </form>
            {busy && !matches && <ListRowsSkeleton rows={3} label="Đang tra cứu học viên…" />}
            {matches && matches.totalCount > 0 && (
              <p className="whitespace-nowrap font-sans text-xs tabular-nums text-text-muted">
                Tìm thấy <strong className="text-brand-orange"><AnimatedNumber value={matches.totalCount} /></strong> học viên khớp yêu cầu
              </p>
            )}
            {matches?.items.length === 0 && <p role="status">Không tìm thấy học viên.</p>}
            {matches && matches.items.length > 0 && (
              <div className="grid gap-2">
                {matches.items.map(m => (
                  <Button
                    disabled={busy}
                    variant="secondary"
                    key={m.id} data-testid={`desk-member-${m.id}`}
                    className="h-auto justify-start rounded-lg border-white/[0.07] bg-white/[0.02] py-2.5 text-left hover:border-white/[0.14] hover:bg-white/[0.05]"
                    onClick={() => { setMethod('VIETQR'); setMember(m); setError('') }}
                  >
                    <span className="flex flex-wrap items-center gap-x-1.5">
                      <span className="font-semibold text-text-primary">{m.fullName} · {getEnumMeta(ACCOUNT_STATUS_META, m.status).label}</span>
                      <span className="whitespace-nowrap text-xs tabular-nums text-brand-orange">· {m.memberCode}</span>
                      <span className="break-all text-xs text-text-secondary">· {m.email}{m.phone && ' · ' + m.phone}</span>
                      <span className="text-xs text-text-secondary">{!m.membershipStatus || m.membershipStatus === 'NONE' ? 'Chưa có gói' : getEnumMeta(MEMBERSHIP_STATUS_META, m.membershipStatus).label}</span>
                    </span>
                  </Button>
                ))}
              </div>
            )}
            {matches && matches.totalCount > 0 && (
              <ManagementPagination
                page={matches.page}
                totalCount={matches.totalCount}
                onPage={page => void lookup(lastQuery, page)}
              />
            )}
          </div>
        </motion.div>
      )}
    </section>
  </ReceptionPortalLayout>
}

export function DeskOrderDetail({ id, onNavigate, onLoggedOut }: CounterProps & { id: string }) {
  const { hasPermission } = usePortalPermissionCheck()
  const [order, setOrder] = useState<ReceptionOrderDto>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cashOrder, setCashOrder] = useState<ReceptionOrderDto>()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [qrError, setQrError] = useState(new URLSearchParams(location.search).has('qrFailed') ? 'Đã tạo đơn. Chưa cấp được mã QR.' : '')
  const reload = useCallback(() => setAttempt(value => value + 1), [])
  useEffect(() => {
    if (busy) return
    const controller = new AbortController()
    let timer: number
    async function poll() {
      try {
        const item = await getReceptionOrderDetailApi(id, controller.signal)
        if (controller.signal.aborted) return
        setOrder(item)
        setError('')
        if (item.status !== 'PENDING') return
      } catch (err) {
        if (controller.signal.aborted || reportAccessDenied(err)) return
        setError(errorText(err))
        if (err instanceof ApiError && [401, 403, 404].includes(err.status)) {
          setOrder(undefined)
          return
        }
      }
      timer = window.setTimeout(poll, 3000)
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [id, busy, attempt])
  async function act(action: 'qr' | 'cancel') {
    if (busy) return
    setBusy(true)
    setConfirmCancel(false)
    setQrError('')
    try {
      if (action === 'qr') await createOrderQrApi(id)
      else await cancelMembershipOrderApi(id)
    } catch (err) { setQrError(errorText(err)) }
    finally { setBusy(false) }
  }
  const { isExpired } = useOrderCountdown(order?.expiresAt ? Date.parse(order.expiresAt) : undefined, order?.status === 'PENDING')
  const pending = order?.status === 'PENDING' && !isExpired
  return <ReceptionPortalLayout title="Chi Tiết Đơn Hàng" activeNav="orders"
    onNavigate={onNavigate} onLoggedOut={onLoggedOut} headerAction={<Button variant="secondary" className="whitespace-nowrap" onClick={() => returnToList(ROUTES.RECEPTION.ORDERS, onNavigate)}>Quay lại danh sách đơn</Button>}>
    {!order && !error ? (
      <DetailPanelSkeleton sections={2} label="Đang tải đơn hàng…" />
    ) : (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
        className={panel}
      >
        <section className="grid min-w-0 gap-4">
          {error && <p role="alert" className="text-status-danger">{error}</p>}
          {order && <>
            <h2 className="flex flex-wrap items-baseline gap-x-2 font-display text-[18px] font-bold tracking-[-0.01em]">
              <span className="whitespace-nowrap font-sans tabular-nums text-brand-orange">{order.orderCode}</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap tabular-nums">{formatVnd(order.amount)}</span>
            </h2>
            <p className="text-sm text-text-secondary">
              Học viên: <strong className="text-text-primary">{order.memberName}</strong>
            </p>
            <p className="text-sm text-text-primary">{order.itemName}</p>
            <p role="status" className="whitespace-nowrap text-sm font-medium text-text-primary">
              {getEnumMeta(ORDER_STATUS_META, order.status === 'PENDING' && isExpired ? 'EXPIRED' : order.status).label}
            </p>
            {order.paidAt && (
              <p className="whitespace-nowrap text-sm tabular-nums text-text-secondary">
                Đã thanh toán lúc {formatDateTimeVn(order.paidAt)}
              </p>
            )}
            <p className="whitespace-nowrap text-sm tabular-nums text-text-secondary">
              Hạn thanh toán: {formatDateTimeVn(order.expiresAt)}
            </p>
            {pending && (
              <div className="grid gap-3 border-t border-white/[0.07] pt-4">
                {order.qrContent ? (
                  <div className="grid gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
                    <VietQrFrame accountName={order.accountName} accountNumber={order.accountNumber} bankName={vietQrBankName(order.qrContent)}>
                      <QRCodeSVG role="img" aria-label="Mã VietQR thanh toán tại quầy" value={order.qrContent} size={230} marginSize={4} />
                    </VietQrFrame>
                    <p className="text-sm text-text-secondary">
                      Nội dung chuyển khoản: <span className="tabular-nums text-text-primary">{order.transferContent}</span>
                    </p>
                  </div>
                ) : hasPermission('payment.qr') && (
                  <Button disabled={busy} className="w-fit whitespace-nowrap" onClick={() => void act('qr')}>
                    Tạo mã VietQR
                  </Button>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {hasPermission('payment.cash') && (
                    <Button disabled={busy} className="whitespace-nowrap" onClick={() => setCashOrder(order)}>
                      Thu tiền mặt
                    </Button>
                  )}
                  {order.orderType === 'MEMBERSHIP' && hasPermission('membership.sell') && (
                    <Button disabled={busy} variant="secondary" className="whitespace-nowrap" onClick={() => setConfirmCancel(true)}>
                      Hủy đơn hàng
                    </Button>
                  )}
                </div>
              </div>
            )}
            {qrError && <p role="alert" className="text-sm text-status-danger">{qrError}</p>}
          </>}
          {cashOrder && <CashCollectionModal order={cashOrder} onClose={() => setCashOrder(undefined)}
            onCollected={result => { setOrder(result.order); setQrError(''); reload() }} />}
          <ConfirmDestructiveModal open={confirmCancel} title="Hủy đơn hàng?" description="Đơn mua gói này sẽ ngừng nhận thanh toán."
            confirmLabel="Xác nhận hủy đơn" onConfirm={() => void act('cancel')} onCancel={() => setConfirmCancel(false)} />
        </section>
      </motion.div>
    )}
  </ReceptionPortalLayout>
}
