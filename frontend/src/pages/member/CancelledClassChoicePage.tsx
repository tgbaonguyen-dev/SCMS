import { useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { StatusDot } from '@/components/domain/StatusDot'
import { LoadErrorState } from '@/components/feedback/LoadErrorState'
import { AnimatedVnd } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { ROUTES } from '@/config/routes'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import { useMemberPortal } from '@/hooks/useMemberPortal'
import { useToast } from '@/hooks/useToast'
import { MemberPortalLayout } from '@/layouts/DashboardLayout/MemberPortalLayout'
import { formatVnd } from '@/utils/currency'
import { formatDateTimeVn, formatDateVn } from '@/utils/date'
import { formatCoachLabel } from '@/utils/format'
import { Select } from '@/components/ui/Select'

/**
 * A notice that stays on the page. The reason, the deadline wording and a failed choice must still be readable after a toast
 * would have closed, so they are not routed through the toast bridge.
 */
function unresolvedMessage(
  state: 'in-flight' | 'unknown' | 'accepted' | 'order-observed',
  readError: string | null,
  outcome: 'unresolved' | 'released' | 'pending-order' | null,
): string {
  const base =
    state === 'accepted'
      ? 'Máy chủ đã xác nhận yêu cầu của bạn nhưng dữ liệu chưa đồng bộ lại. Bạn không cần gửi lại; hệ thống khóa mọi lựa chọn cho đến khi máy chủ báo thông báo này đã đóng.'
      : 'Yêu cầu bạn gửi trước đó chưa có kết quả rõ ràng (kết nối bị ngắt, trang được tải lại hoặc máy chủ trả dữ liệu không hợp lệ) nên có thể đã được ghi nhận. Hệ thống không tự gửi lại và khóa mọi lựa chọn.'
  if (readError) return `${base} Chưa kiểm tra lại được: ${readError}`
  if (outcome === 'unresolved') {
    return `${base} Máy chủ vẫn hiển thị thông báo này và không có thông tin nào cho biết yêu cầu trước đó đã được xử lý hay chưa (cần mã thao tác từ máy chủ). Lựa chọn vẫn bị khóa, vui lòng không gửi lại.`
  }
  return `${base} Hãy kiểm tra lại kết quả, thao tác này chỉ đọc dữ liệu.`
}

function PersistentNotice({
  variant,
  title,
  description,
}: {
  variant: 'error' | 'warning'
  title: string
  description: string
}) {
  const tone =
    variant === 'error'
      ? 'border-status-danger/40 bg-status-danger/10'
      : 'border-brand-orange/40 bg-brand-orange/10'
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex flex-col gap-1 rounded-lg border p-4 ${tone}`}
    >
      <p className="font-sans text-[14px] font-semibold text-text-primary">{title}</p>
      <p className="font-sans text-[13.5px] leading-[1.55] text-text-secondary">{description}</p>
    </div>
  )
}

export interface CancelledClassChoicePageProps {
  noticeId?: string
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

/**
 * Screen: M10 · Chọn phương án lớp bị hủy (Hoàn tiền / Chuyển lớp) | UC33, BR-6 | Figma: 37:196
 */
export function CancelledClassChoicePage({
  noticeId,
  onNavigate,
  onLoggedOut,
}: CancelledClassChoicePageProps) {
  const {
    cancelledChoices,
    openClasses,
    portalReadStatus,
    pendingDifferenceOrders,
    unresolvedChoices,
    reconcileCancelledChoice,
    isLoadingPortalData,
    refreshPortalData,
    chooseCancelledClassRefund,
    chooseCancelledClassTransfer,
  } = useMemberPortal()
  const { showToast } = useToast()

  // A notice id in the route names exactly that notice: if it is not in the list (already handled, or never existed)
  // another notice is never substituted, or the member would act on a class they did not open.
  const notice = noticeId
    ? cancelledChoices.find((c) => c.id === noticeId)
    : (cancelledChoices.find((c) => c.status === 'PendingChoice') ?? cancelledChoices[0])

  const transferableClasses = useMemo(() => {
    const noticeCoursePrefix = notice?.className.split('—')[0]?.trim().toLowerCase() ?? ''
    const rankClass = (cls: (typeof openClasses)[number]): number => {
      if (!notice) return 2
      const courseLower = cls.courseName.trim().toLowerCase()
      if (
        courseLower &&
        (courseLower === noticeCoursePrefix ||
          notice.className.toLowerCase().includes(courseLower))
      ) {
        return 0
      }
      if (cls.sportName === notice.sportName) return 1
      return 2
    }

    return openClasses
      .filter((cls) => cls.enrolledCount < cls.capacity && cls.name !== notice?.className)
      .sort((a, b) => rankClass(a) - rankClass(b))
  }, [notice, openClasses])

  const [selectedTargetId, setSelectedTargetId] = useState<string>(
    () => transferableClasses[0]?.id ?? '',
  )
  const [confirmRefundStep, setConfirmRefundStep] = useState(false)
  const [confirmTransferStep, setConfirmTransferStep] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  // Which choice is being sent. Both choices stay disabled while one is pending; the ref also stops a double click
  // that lands before React re-renders.
  const [submitting, setSubmitting] = useState<'refund' | 'transfer' | null>(null)
  const submitLock = useRef(false)
  // What the server accepted. Kept here because the reload that follows may drop the notice from the list,
  // or fail, and the member must still see the result and never be asked to choose again.
  const [completion, setCompletion] = useState<{
    kind: 'refund' | 'transfer'
    className: string
    amountVnd: number | null
    targetName?: string
    refreshed: boolean
  } | null>(null)
  // A request whose outcome is not settled is kept by the provider (durably, per account and notice), so it survives a
  // reload and a route change. This state only holds the result of the member's own read-only checks.
  const [check, setCheck] = useState<{
    checking: boolean
    readError: string | null
    outcome: 'unresolved' | 'released' | 'pending-order' | null
  }>({ checking: false, readError: null, outcome: null })
  const [closedNotice, setClosedNotice] = useState<{ className: string } | null>(null)
  const isSubmitting = submitting !== null
  // The accepted choice never changes; only the warning about stale data goes away once a later read succeeds.
  const allPortalReadsReady = Object.values(portalReadStatus).every((status) => status === 'ready')
  const [renderedAtMs] = useState(() => Date.now())

  // The deadline comes from the server (the configurable choice period); no deadline is computed here.
  const isChoiceExpired = useMemo(() => {
    if (!notice?.choiceDeadlineIso) return false
    const deadlineMs = new Date(notice.choiceDeadlineIso).getTime()
    return !Number.isNaN(deadlineMs) && deadlineMs <= renderedAtMs
  }, [notice, renderedAtMs])

  // The amount paid must come from the server; without it neither choice can be shown honestly.
  const paidAmountVnd = notice?.paidAmountVnd ?? null
  const isAmountMissing = Boolean(notice) && paidAmountVnd === null
  // The API does not say which cancelled notice a pending difference order belongs to, so any pending order locks every notice.
  const pendingDifferenceOrder = pendingDifferenceOrders[0]
  const unresolvedChoice = notice ? unresolvedChoices[notice.id] : undefined
  const isStateUnverified = Boolean(notice) && portalReadStatus.dashboard !== 'ready'
  const controlsLocked =
    isSubmitting ||
    isChoiceExpired ||
    isAmountMissing ||
    Boolean(pendingDifferenceOrder) ||
    isStateUnverified ||
    Boolean(unresolvedChoice)

  const selectedTarget =
    transferableClasses.find((cls) => cls.id === selectedTargetId) ?? transferableClasses[0]

  const priceDifference =
    paidAmountVnd !== null && selectedTarget ? Math.max(0, selectedTarget.priceVnd - paidAmountVnd) : 0

  const handleConfirmRefund = async () => {
    if (!notice || submitLock.current || isChoiceExpired || paidAmountVnd === null) return
    submitLock.current = true
    setSubmitting('refund')
    setActionError(null)
    try {
      const result = await chooseCancelledClassRefund(notice.id)
      // Another account signed in while the request was open: this screen is not theirs, so say nothing.
      if (result.signInChanged) return
      if (result.outcomeUnknown) {
        setConfirmRefundStep(false)
        setCheck({ checking: false, readError: null, outcome: null })
        return
      }
      if (!result.ok) {
        setActionError(result.error ?? 'Không thể gửi yêu cầu hoàn tiền.')
        return
      }
      setCompletion({
        kind: 'refund',
        className: notice.className,
        amountVnd: paidAmountVnd,
        refreshed: result.data?.refreshed ?? true,
      })
      setConfirmRefundStep(false)
      showToast({
        variant: 'success',
        title: 'Đã gửi yêu cầu hoàn tiền 100%',
        description: `Trung tâm sẽ hoàn ${formatVnd(paidAmountVnd)} ngoài hệ thống trong 3–5 ngày làm việc.`,
      })
    } finally {
      submitLock.current = false
      setSubmitting(null)
    }
  }

  const handleConfirmTransfer = async () => {
    if (!notice || !selectedTarget || submitLock.current || isChoiceExpired || paidAmountVnd === null) return
    submitLock.current = true
    setSubmitting('transfer')
    setActionError(null)
    try {
      const result = await chooseCancelledClassTransfer(notice.id, selectedTarget.id)
      if (result.signInChanged) return
      if (result.outcomeUnknown) {
        setConfirmTransferStep(false)
        setCheck({ checking: false, readError: null, outcome: null })
        return
      }
      if (!result.ok) {
        // The failure leaves the confirmation open and every control usable, so the member can retry or change class.
        setActionError(result.error ?? 'Không thể chuyển sang lớp đã chọn.')
        return
      }
      setConfirmTransferStep(false)

      if (result.data?.order) {
        showToast({
          variant: 'info',
          title: `Đã tạo đơn chênh lệch ${result.data.order.orderCode}`,
          description: `Thanh toán thêm ${formatVnd(priceDifference)} qua VietQR trước khi đơn chênh lệch hết hạn để hoàn tất chuyển lớp.`,
        })
        onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: result.data.order.id })
        return
      }

      showToast({
        variant: result.data?.refreshed === false ? 'warning' : 'success',
        title: `Đã chuyển sang lớp ${selectedTarget.name}`,
        description:
          result.data?.refreshed === false
            ? 'Yêu cầu chuyển lớp đã được ghi nhận, bạn không cần gửi lại. Chưa làm mới được lịch học, hãy dùng nút "Thử lại" ở trang Lịch học.'
            : 'Lịch học của bạn đã được cập nhật tự động (không phát sinh chi phí).',
      })
      onNavigate(ROUTES.MEMBER.SCHEDULE)
    } finally {
      submitLock.current = false
      setSubmitting(null)
    }
  }

  const handleReconcile = async () => {
    if (!notice || check.checking) return
    setCheck({ checking: true, readError: null, outcome: null })
    const result = await reconcileCancelledChoice(notice.id)
    if (result.signInChanged) return
    if (!result.ok || !result.data) {
      setCheck({ checking: false, readError: result.error ?? 'Không kiểm tra được trạng thái từ máy chủ.', outcome: null })
      return
    }
    if (result.data.outcome === 'closed') setClosedNotice({ className: notice.className })
    setCheck({
      checking: false,
      readError: null,
      outcome: result.data.outcome === 'closed' ? null : result.data.outcome,
    })
  }

  const deadlineLabel = notice?.choiceDeadlineIso ? formatDateTimeVn(notice.choiceDeadlineIso) : null
  const resolvedPanel = (params: {
    heading: string
    className: string
    body: string
  }) => (
    <section className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md">
      <StatusDot tone="success" label={params.heading} textClassName="text-status-success" />
      <h2 className="font-display text-[22px] font-bold tracking-tight text-text-primary">
        {params.className}
      </h2>
      <p className="max-w-[680px] font-sans text-[14px] leading-[1.6] text-text-secondary">
        {params.body}
      </p>
      <div className="flex flex-wrap gap-3 pt-1">
        <Button type="button" variant="primary" onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}>
          XEM LỊCH HỌC CỦA TÔI
        </Button>
        <Button type="button" variant="secondary" onClick={() => onNavigate(ROUTES.MEMBER.HOME)}>
          VỀ TRANG CHỦ
        </Button>
      </div>
    </section>
  )

  return (
    <MemberPortalLayout
      activeNav="schedule"
      title="Lựa Chọn Xử Lý Lớp Hủy"
      subtitle={
        completion
          ? `Lớp ${completion.className} đã hủy.`
          : notice
            ? `Lớp ${notice.className} đã hủy${paidAmountVnd !== null ? ` (${formatVnd(paidAmountVnd)})` : ''}.${
                deadlineLabel ? ` Hạn chọn phương án: ${deadlineLabel}.` : ''
              }`
            : 'Không có lớp học bị hủy nào đang chờ xử lý.'
      }
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      {completion ? (
        <div className="flex flex-col gap-4">
          {!completion.refreshed && !allPortalReadsReady ? (
            <LoadErrorState
              title="Yêu cầu đã được ghi nhận nhưng chưa làm mới được dữ liệu"
              message="Lựa chọn của bạn đã được máy chủ ghi nhận, bạn không cần chọn lại. Dữ liệu trên màn hình có thể chưa phải bản mới nhất."
              isRetrying={isLoadingPortalData}
              onRetry={() => void refreshPortalData()}
            />
          ) : null}
          {resolvedPanel({
            heading: completion.kind === 'refund' ? 'ĐÃ CHỌN HOÀN TIỀN 100%' : 'ĐÃ CHUYỂN LỚP THÀNH CÔNG',
            className: completion.className,
            body:
              completion.kind === 'refund'
                ? `Yêu cầu hoàn tiền${completion.amountVnd !== null ? ` ${formatVnd(completion.amountVnd)}` : ''} của bạn đã được ghi nhận ở trạng thái Chờ hoàn tiền. Quản lý sẽ chuyển khoản ngoài hệ thống và cập nhật mã tham chiếu trong 3–5 ngày làm việc.`
                : `Bạn đã chuyển sang lớp ${completion.targetName ?? 'mới'}.`,
          })}
        </div>
      ) : closedNotice && !notice ? (
        <div role="status" className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7">
          <h2 className="font-display text-[20px] font-bold text-text-primary">Thông báo này không còn chờ bạn chọn</h2>
          <p className="max-w-[680px] font-sans text-[14px] leading-[1.6] text-text-secondary">
            Máy chủ cho biết lớp {closedNotice.className} không còn ở trạng thái chờ chọn. Hệ thống không thể cho biết phương án
            nào đã được ghi nhận. Bạn không cần gửi lại, hãy kiểm tra kết quả trong Lịch học của tôi.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="primary" onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}>
              XEM LỊCH HỌC CỦA TÔI
            </Button>
            <Button type="button" variant="secondary" onClick={() => onNavigate(ROUTES.MEMBER.HOME)}>
              VỀ TRANG CHỦ
            </Button>
          </div>
        </div>
      ) : notice && unresolvedChoice && !pendingDifferenceOrder && !isSubmitting ? (
        <div className="flex flex-col gap-4">
          <LoadErrorState
            title="Chưa xác định được kết quả"
            message={unresolvedMessage(unresolvedChoice.state, check.readError, check.outcome)}
            isRetrying={check.checking}
            onRetry={() => void handleReconcile()}
          />
        </div>
      ) : !notice ? (
        <div className="flex flex-col items-start gap-4">
          {portalReadStatus.dashboard === 'error' ? (
            <LoadErrorState
              message="Không tải được thông báo hủy lớp từ máy chủ nên chưa thể hiển thị phương án. Bạn chưa chọn gì, hãy thử tải lại."
              isRetrying={isLoadingPortalData}
              onRetry={() => void refreshPortalData()}
              secondaryActionLabel="QUAY LẠI LỊCH HỌC CỦA TÔI"
              onSecondaryAction={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
            />
          ) : portalReadStatus.dashboard === 'loading' ? (
            <p role="status" className="font-sans text-[14px] text-text-secondary">
              Đang tải thông báo hủy lớp...
            </p>
          ) : (
            <div className="flex flex-col items-start gap-4 rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-7 backdrop-blur-md">
              <p className="font-sans text-[14px] text-text-secondary">
                {noticeId
                  ? 'Thông báo hủy lớp này không còn chờ xử lý hoặc không tồn tại. Bạn có thể xem kết quả trong Lịch học của tôi.'
                  : 'Hiện tại bạn không có thông báo hủy lớp nào cần xử lý.'}
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => onNavigate(ROUTES.MEMBER.SCHEDULE)}
              >
                QUAY LẠI LỊCH HỌC CỦA TÔI
              </Button>
            </div>
          )}
        </div>
      ) : notice.status !== 'PendingChoice' ? (
        resolvedPanel({
          heading: notice.status === 'PendingRefund' ? 'ĐÃ CHỌN HOÀN TIỀN 100%' : 'ĐÃ CHUYỂN LỚP THÀNH CÔNG',
          className: notice.className,
          body:
            notice.status === 'PendingRefund'
              ? `Yêu cầu hoàn tiền${notice.paidAmountVnd !== null ? ` ${formatVnd(notice.paidAmountVnd)}` : ''} của bạn đã được ghi nhận ở trạng thái Chờ hoàn tiền. Quản lý sẽ chuyển khoản ngoài hệ thống và cập nhật mã tham chiếu trong 3–5 ngày làm việc.`
              : `Bạn đã chuyển sang lớp ${notice.transferredToClassName ?? 'mới'}. Bạn có thể kiểm tra lịch buổi học mới trong Lịch học của tôi.`,
        })
      ) : (
        /* Pending Choice — 2-Column Options */
        <div className="flex flex-col gap-5">
          {isChoiceExpired ? (
            <PersistentNotice
              variant="error"
              title="Đã quá thời hạn chọn phương án"
              description="Thời hạn chọn phương án của lớp này đã kết thúc. Quản lý sẽ quyết định phương án xử lý và trung tâm sẽ liên hệ với bạn."
            />
          ) : (
            <PersistentNotice
              variant="warning"
              title={`Lý do trung tâm hủy lớp ${notice.className}`}
              description={`${notice.cancelledReason} · ${
                deadlineLabel
                  ? `Hạn chọn phương án: ${deadlineLabel}${notice.daysLeftToChoose !== null ? ` (còn ${notice.daysLeftToChoose} ngày)` : ''}. `
                  : ''
              }Quá hạn chọn mà chưa chọn, Quản lý sẽ quyết định phương án xử lý.`}
            />
          )}

          {pendingDifferenceOrder ? (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border border-brand-orange/40 bg-brand-orange/10 p-4">
              <div className="flex flex-col gap-1">
                <p className="font-sans text-[14px] font-semibold text-text-primary">
                  Bạn đang có đơn chênh lệch chuyển lớp chờ thanh toán
                </p>
                <p className="font-sans text-[13.5px] leading-[1.55] text-text-secondary">
                  Đơn {pendingDifferenceOrder.orderCode} ({formatVnd(pendingDifferenceOrder.amountVnd)}), hết hạn lúc{' '}
                  {formatDateTimeVn(new Date(pendingDifferenceOrder.expiresAtMs).toISOString())}. Hệ thống chưa biết đơn này thuộc
                  thông báo nào nên tạm khóa mọi lựa chọn. Hãy hoàn tất thanh toán hoặc chờ đơn hết hạn, không tạo thêm yêu cầu.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => onNavigate(ROUTES.MEMBER.PAYMENT_QR, { orderId: pendingDifferenceOrder.id })}
                >
                  TIẾP TỤC THANH TOÁN
                </Button>
                <Button type="button" variant="secondary" disabled={isLoadingPortalData} onClick={() => void refreshPortalData()}>
                  {isLoadingPortalData ? 'Đang kiểm tra...' : 'KIỂM TRA LẠI'}
                </Button>
              </div>
            </div>
          ) : null}

          {check.outcome === 'released' && !unresolvedChoice ? (
            <PersistentNotice
              variant="warning"
              title="Yêu cầu trước đó đã được xử lý xong"
              description="Đơn chênh lệch của lựa chọn trước đã hết hiệu lực và thông báo đang chờ bạn chọn lại. Bạn có thể chọn phương án mới."
            />
          ) : null}

          {isStateUnverified && !isLoadingPortalData ? (
            <LoadErrorState
              title="Chưa xác minh được trạng thái hiện tại"
              message="Không tải được dữ liệu mới nhất từ máy chủ nên tạm khóa các lựa chọn. Thử lại chỉ tải lại dữ liệu."
              onRetry={() => void refreshPortalData()}
            />
          ) : null}

          {isAmountMissing ? (
            <LoadErrorState
              title="Chưa có số tiền đã thanh toán"
              message="Máy chủ chưa trả về số tiền đã thanh toán cho lớp này nên chưa thể chọn phương án. Hãy tải lại dữ liệu."
              isRetrying={isLoadingPortalData}
              onRetry={() => void refreshPortalData()}
            />
          ) : null}

          {actionError ? (
            <PersistentNotice
              variant="error"
              title="Không thể thực hiện phương án đã chọn"
              description={actionError}
            />
          ) : null}

          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* PHƯƠNG ÁN 01: HOÀN TIỀN 100% */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="h-full rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-6 backdrop-blur-md sm:p-7">
                <div className="flex h-full flex-col justify-between gap-5">
                  <div className="flex flex-col gap-3">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.48px] text-text-muted">
                      Phương án 01
                    </span>
                    <h2 className="font-display text-[22px] font-bold tracking-tight text-text-primary">
                      Hoàn tiền 100%
                    </h2>
                    <p className="whitespace-nowrap font-display text-[30px] font-bold leading-[1.2] tabular-nums text-text-primary">
                      {paidAmountVnd !== null ? <AnimatedVnd value={paidAmountVnd} /> : 'Chưa xác định'}
                    </p>
                    <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                      Trung tâm sẽ chuyển khoản hoàn tiền ngoài hệ thống và cập nhật mã tham chiếu biên
                      nhận hoàn trong 3–5 ngày làm việc.
                    </p>
                  </div>

                  {confirmRefundStep ? (
                    <div className="flex flex-col gap-2.5 rounded-lg border border-brand-orange/35 bg-brand-orange/10 p-3.5">
                      <p className="font-sans text-[13px] font-medium text-text-primary">
                        Xác nhận chọn hoàn tiền {paidAmountVnd !== null ? formatVnd(paidAmountVnd) : ''}? Lựa chọn này không
                        thể hoàn tác sau khi gửi.
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        <Button
                          type="button"
                          variant="primary"
                          disabled={controlsLocked}
                          aria-busy={submitting === 'refund'}
                          onClick={() => void handleConfirmRefund()}
                        >
                          {submitting === 'refund' ? 'ĐANG GỬI...' : 'XÁC NHẬN HOÀN TIỀN'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isSubmitting}
                          onClick={() => setConfirmRefundStep(false)}
                        >
                          QUAY LẠI
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={controlsLocked}
                        onClick={() => {
                          setConfirmTransferStep(false)
                          setConfirmRefundStep(true)
                        }}
                      >
                        CHỌN HOÀN TIỀN
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>

            {/* PHƯƠNG ÁN 02: CHUYỂN SANG LỚP KHÁC */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="h-full rounded-xl border border-brand-orange/40 bg-[#0e0e12]/90 p-6 backdrop-blur-md sm:p-7">
                <div className="flex h-full flex-col justify-between gap-5">
                  <div className="flex flex-col gap-3">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.48px] text-brand-orange">
                      Phương án 02 · Khuyến nghị
                    </span>
                    <h2 className="font-display text-[22px] font-bold tracking-tight text-text-primary">
                      Chuyển sang lớp khác
                    </h2>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="transfer-target-class"
                        className="font-sans text-[11px] font-semibold uppercase tracking-[0.48px] text-text-muted"
                      >
                        Chọn lớp thay thế đang mở
                      </label>
                      <Select
                        id="transfer-target-class"
                        disabled={controlsLocked}
                        value={selectedTarget?.id ?? ''}
                        onChange={(e) => {
                          setSelectedTargetId(e.target.value)
                          setConfirmTransferStep(false)
                        }}
                        className="h-[44px] w-full rounded-lg border border-white/[0.09] bg-[#0b0d12] px-3.5 font-sans text-[14px] text-text-primary focus:border-brand-orange focus:outline-none disabled:opacity-60"
                      >
                        {transferableClasses.map((cls) => {
                          const noticeCoursePrefix = notice.className.split('—')[0]?.trim().toLowerCase() ?? ''
                          const isSameCourse =
                            cls.courseName.trim().toLowerCase() === noticeCoursePrefix ||
                            notice.className.toLowerCase().includes(cls.courseName.trim().toLowerCase())
                          const tag = isSameCourse
                            ? '[Cùng khóa] '
                            : cls.sportName === notice.sportName
                              ? '[Cùng môn] '
                              : ''
                          return (
                            <option key={cls.id} value={cls.id}>
                              {tag}
                              {cls.name} ({cls.priceVnd === 0 ? 'Miễn phí' : formatVnd(cls.priceVnd)}) ·
                              Khai giảng {formatDateVn(cls.startDateIso)}
                            </option>
                          )
                        })}
                      </Select>
                    </div>

                    {selectedTarget ? (
                      <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3.5">
                        <p className="font-sans text-[13px] font-semibold text-text-primary">
                          {selectedTarget.name} · {formatCoachLabel(selectedTarget.coachName)}
                        </p>
                        <p className="mt-1 font-sans text-[12px] text-text-secondary">
                          {selectedTarget.scheduleRuleLabel} · {selectedTarget.roomName} · Còn{' '}
                          {selectedTarget.capacity - selectedTarget.enrolledCount}/
                          {selectedTarget.capacity} chỗ
                        </p>
                      </div>
                    ) : null}

                    <p className="font-sans text-[14px] leading-[1.55] text-text-secondary">
                      {priceDifference > 0 ? (
                        <>
                          Chênh lệch cần trả thêm qua VietQR:{' '}
                          <span className="whitespace-nowrap font-semibold tabular-nums text-brand-orange">
                            +{formatVnd(priceDifference)}
                          </span>
                          . Đơn chênh lệch có thời hạn riêng, hiển thị trên đơn sau khi tạo.
                        </>
                      ) : (
                        <>
                          Chênh lệch cần trả thêm:{' '}
                          <span className="whitespace-nowrap font-semibold text-status-success">
                            0 ₫ (Miễn phí)
                          </span>
                          . Lớp mới có học phí bằng hoặc thấp hơn nên được chuyển ngay (không hoàn phần
                          chênh lệch).
                        </>
                      )}
                    </p>
                  </div>

                  {confirmTransferStep && selectedTarget ? (
                    <div className="flex flex-col gap-2.5 rounded-lg border border-brand-orange/35 bg-brand-orange/10 p-3.5">
                      <p className="font-sans text-[13px] font-medium text-text-primary">
                        Xác nhận chuyển sang lớp <strong>{selectedTarget.name}</strong>
                        {priceDifference > 0
                          ? ` và thanh toán thêm ${formatVnd(priceDifference)} qua VietQR trước khi đơn chênh lệch hết hạn`
                          : ' (miễn phí, không hoàn phần chênh lệch nếu thấp hơn)'}
                        ? Lựa chọn này không thể hoàn tác.
                      </p>
                      <div className="flex flex-wrap gap-2.5">
                        <Button
                          type="button"
                          variant="primary"
                          disabled={controlsLocked}
                          aria-busy={submitting === 'transfer'}
                          onClick={() => void handleConfirmTransfer()}
                        >
                          {submitting === 'transfer' ? 'ĐANG GỬI...' : 'ĐỒNG Ý CHUYỂN LỚP'}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={isSubmitting}
                          onClick={() => setConfirmTransferStep(false)}
                        >
                          QUAY LẠI
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <Button
                        type="button"
                        variant="primary"
                        disabled={!selectedTarget || controlsLocked}
                        onClick={() => {
                          setConfirmRefundStep(false)
                          setConfirmTransferStep(true)
                        }}
                      >
                        {priceDifference > 0
                          ? `CHUYỂN LỚP & TRẢ THÊM ${formatVnd(priceDifference)}`
                          : 'CHỌN CHUYỂN LỚP MIỄN PHÍ'}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </section>
        </div>
      )}
    </MemberPortalLayout>
  )
}
