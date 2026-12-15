import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRightLeft, Banknote, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { usePortalPermissionCheck } from '@/app/router/portalPermissionsContext'
import { StatusDot } from '@/components/domain/StatusDot'
import { InlineBanner } from '@/components/feedback/InlineBanner'
import { ManagementDialog } from '@/components/management/ManagementDialog'
import { TableActionGroup, TableIconAction } from '@/components/management/ManagementTable'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { Button } from '@/components/ui/Button'
import { ListRowsSkeleton } from '@/components/ui/Skeleton'
import { AcceptPaymentConfirmDialog } from '@/features/payments/components/AcceptPaymentConfirmDialog'
import { RefundHistoryPanel } from '@/features/payments/components/RefundHistoryPanel'
import type { LogoutReason } from '@/features/auth/types/auth.types'
import {
  getNeedsActionQueueApi,
  recordRefundApi,
  resolveNeedsActionApi,
} from '@/features/payments/api/receptionBillingApi'
import type {
  NeedsActionItemDto,
  NeedsActionItemType,
} from '@/features/payments/types/receptionBilling.types'
import { useToast } from '@/hooks/useToast'
import { ReceptionPortalLayout } from '@/layouts/DashboardLayout/ReceptionPortalLayout'
import { formatVnd, parseVndInput } from '@/utils/currency'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'

export interface ReceptionNeedsActionPageProps {
  onNavigate: (path: string, state?: Record<string, string>) => void
  onLoggedOut: (reason: LogoutReason) => void
}

const TYPE_FILTERS: Array<{ id: NeedsActionItemType | ''; label: string }> = [
  { id: '', label: 'Tất cả' },
  { id: 'NEEDS_ACTION', label: 'Lệch tiền / Hết chỗ' },
  { id: 'DUPLICATE', label: 'Trả trùng' },
  { id: 'PENDING_REFUND', label: 'Chờ hoàn tiền' },
]

function getTypeMeta(type: NeedsActionItemType): {
  tone: 'danger' | 'warning' | 'orange'
  label: string
} {
  switch (type) {
    case 'DUPLICATE':
      return { tone: 'warning', label: 'Thanh toán trùng' }
    case 'PENDING_REFUND':
      return { tone: 'orange', label: 'Chờ hoàn tiền' }
    default:
      return { tone: 'danger', label: 'Lệch tiền / Hết chỗ' }
  }
}

const NEEDS_ACTION_REASON_LABELS: Record<string, string> = {
  AMOUNT_MISMATCH: 'Số tiền chuyển khoản không khớp với giá trị đơn hàng.',
  LATE_FULL: 'Tiền chuyển khoản về trễ khi lớp học đã đủ sĩ số.',
  CANCELLED_ORDER: 'Tiền chuyển khoản về sau khi đơn hàng đã bị hủy.',
  DUPLICATE_PAYMENT: 'Phát hiện giao dịch thanh toán trùng lặp cho cùng một đơn hàng.',
  // The queue tells the two refund causes apart: the center cancelled the class, or the member cancelled in time.
  CLASS_CANCELLED: 'Trung tâm hủy lớp — chờ hoàn tiền 100% hoặc chuyển lớp cho học viên.',
  // Neutral on purpose: the backend returns this code both when the member cancels and when staff cancel on the member's behalf.
  MEMBER_CANCELLED: 'Đăng ký lớp đã được hủy và đang chờ hoàn tiền.',
  AWAITING_REFUND: 'Học viên yêu cầu hoàn tiền cho lớp đã hủy.',
}

function formatNeedsActionReason(reason: string): string {
  return NEEDS_ACTION_REASON_LABELS[reason.trim().toUpperCase()] ?? reason
}

/** Default note of the refund dialog: the Vietnamese cause, or empty for a code the screen does not know (never a raw code). */
function refundNoteFor(reason: string): string {
  return NEEDS_ACTION_REASON_LABELS[reason.trim().toUpperCase()] ?? ''
}

/**
 * Screen: R08 · Hàng đợi Cần xử lý (UC37, FR-3.6)
 * Supports ACCEPT, TRANSFER_CLASS, and Record Refund (POST /api/refunds with referenceCode).
 * AC: Resolved items disappear immediately from the queue.
 */
export function ReceptionNeedsActionPage({
  onNavigate,
  onLoggedOut,
}: ReceptionNeedsActionPageProps) {
  const { showToast } = useToast()
  const { hasPermission } = usePortalPermissionCheck()
  const canResolvePayment = hasPermission('payment.resolve')
  const canRecordRefund = hasPermission('refund.record')
  const [typeFilter, setTypeFilter] = useState<NeedsActionItemType | ''>('')
  const [items, setItems] = useState<NeedsActionItemDto[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [processingId, setProcessingId] = useState<number | null>(null)
  // Bumped after a refund is recorded so the refund history reloads from the server.
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

  // Accept confirmation: the accept mutation runs only from the dialog's confirm button.
  const [acceptTarget, setAcceptTarget] = useState<Pick<NeedsActionItemDto, 'id' | 'sourceType' | 'referenceCode'> | null>(null)
  const [accepting, setAccepting] = useState(false)
  // While the accept request runs the queue may drop the item; the dialog keeps showing what was confirmed.
  const [acceptedSnapshot, setAcceptedSnapshot] = useState<NeedsActionItemDto | null>(null)
  const acceptLock = useRef(false)

  // Transfer Class Modal state
  const [transferTarget, setTransferTarget] = useState<NeedsActionItemDto | null>(null)
  const [selectedTargetClassId, setSelectedTargetClassId] = useState('')
  const [transferNote, setTransferNote] = useState('')

  // Record Refund Modal state
  const [refundTarget, setRefundTarget] = useState<NeedsActionItemDto | null>(null)
  const [transferDate, setTransferDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }))
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReferenceCode, setRefundReferenceCode] = useState('')
  const [refundReason, setRefundReason] = useState('')

  const loadQueue = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true)
      setErrorMsg(null)
      try {
        const res = await getNeedsActionQueueApi(
          { type: typeFilter || undefined, page: 1, pageSize: 50 },
          signal,
        )
        if (!signal?.aborted) {
          setItems(res.items ?? [])
          setTotalCount(res.totalCount ?? 0)
        }
      } catch (err) {
        if (!signal?.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải hàng đợi cần xử lý.')
        }
      } finally {
        if (!signal?.aborted) setIsLoading(false)
      }
    },
    [typeFilter],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadQueue(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadQueue])

  const removeFromQueueLocally = (removed: NeedsActionItemDto) => {
    setItems((prev) => prev.filter((item) => item.id !== removed.id || item.type !== removed.type))
    setTotalCount((c) => Math.max(0, c - 1))
  }

  const handleAccept = async (item: NeedsActionItemDto) => {
    setProcessingId(item.id)
    setErrorMsg(null)
    try {
      await resolveNeedsActionApi(item.id, { action: 'ACCEPT' })
      removeFromQueueLocally(item)
      showToast({
        variant: 'success',
        title: `Đã chấp nhận đơn ${item.referenceCode}`,
        description: 'Mục ngoại lệ đã được xử lý và gỡ khỏi hàng đợi cần xử lý.',
      })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chấp nhận mục này.')
    } finally {
      setProcessingId(null)
    }
  }

  // The dialog shows the item as the queue holds it now, so a changed or removed item is never confirmed from stale data.
  const liveAcceptItem = acceptTarget
    ? (items.find((item) => item.id === acceptTarget.id && item.sourceType === acceptTarget.sourceType) ?? null)
    : null
  const canConfirmAccept = Boolean(canResolvePayment && liveAcceptItem &&
    liveAcceptItem.sourceType === 'ORDER' && liveAcceptItem.type === 'NEEDS_ACTION' &&
    liveAcceptItem.referenceCode === acceptTarget?.referenceCode && /^DH\d{8}$/.test(liveAcceptItem.referenceCode) &&
    liveAcceptItem.memberName?.trim() && ['MEMBERSHIP', 'CLASS', 'CLASS_DIFFERENCE'].some((type) => type === liveAcceptItem.orderType) &&
    Number.isSafeInteger(liveAcceptItem.receivedAmount) && liveAcceptItem.receivedAmount > 0)

  const handleConfirmAccept = async () => {
    if (!canConfirmAccept || !liveAcceptItem || acceptLock.current) return
    acceptLock.current = true
    setAcceptedSnapshot(liveAcceptItem)
    setAccepting(true)
    try {
      await handleAccept(liveAcceptItem)
    } finally {
      acceptLock.current = false
      setAccepting(false)
      setAcceptTarget(null)
    }
  }

  const handleConfirmTransfer = async () => {
    if (!transferTarget) return
    const targetClassNum = Number(selectedTargetClassId)
    if (!targetClassNum) {
      setErrorMsg('Vui lòng chọn lớp đích còn chỗ để chuyển.')
      return
    }
    setProcessingId(transferTarget.id)
    setErrorMsg(null)
    try {
      await resolveNeedsActionApi(transferTarget.id, {
        action: 'TRANSFER_CLASS',
        targetClassId: targetClassNum,
        note: transferNote.trim() || undefined,
      })
      removeFromQueueLocally(transferTarget)
      showToast({
        variant: 'success',
        title: `Đã chuyển lớp cho ${transferTarget.referenceCode}`,
        description: 'Mục ngoại lệ đã được xử lý và gỡ khỏi hàng đợi cần xử lý.',
      })
      setTransferTarget(null)
      setSelectedTargetClassId('')
      setTransferNote('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể chuyển lớp lúc này.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleConfirmRefund = async () => {
    if (!refundTarget) return
    const parsedRefund = parseVndInput(refundAmount)
    const amountNum = Number.isNaN(parsedRefund) ? 0 : parsedRefund
    if (amountNum <= 0) {
      setErrorMsg('Số tiền hoàn phải lớn hơn 0.')
      return
    }
    if (!refundReferenceCode.trim()) {
      setErrorMsg('Vui lòng nhập mã tham chiếu giao dịch hoàn tiền (bắt buộc).')
      return
    }
    if (!refundReason.trim()) {
      setErrorMsg('Vui lòng nhập lý do hoàn tiền.')
      return
    }
    setProcessingId(refundTarget.id)
    setErrorMsg(null)
    try {
      await recordRefundApi(
        {
          transferDate,
          sourceType: refundTarget.sourceType,
          sourceId: refundTarget.sourceId,
          amount: amountNum,
          referenceCode: refundReferenceCode.trim(),
          reason: refundReason.trim(),
        },
      )
      removeFromQueueLocally(refundTarget)
      setHistoryRefreshKey((key) => key + 1)
      showToast({
        variant: 'success',
        title: `Đã ghi nhận hoàn tiền ${formatVnd(amountNum)}`,
        description: `Mã tham chiếu ${refundReferenceCode.trim()} đã lưu vào nhật ký và gỡ khỏi hàng đợi cần xử lý.`,
      })
      setRefundTarget(null)
      setRefundAmount('')
      setRefundReferenceCode('')
      setRefundReason('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể ghi nhận hoàn tiền lúc này.')
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <ReceptionPortalLayout
      activeNav="needs-action"
      title="Cần Xử Lý"
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    >
      <div className="flex flex-col gap-[20px]">
        {/* Type Filter Chips */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24 }}
          className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-4 backdrop-blur-md"
        >
          <section className="flex flex-wrap items-center justify-between gap-[12px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              {TYPE_FILTERS.map((chip) => {
                const active = typeFilter === chip.id
                return (
                  <button
                    key={chip.id || 'all'}
                    type="button"
                    onClick={() => setTypeFilter(chip.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-lg border px-[14px] py-[8px] font-sans text-[13px] font-semibold transition-colors ${
                      active
                        ? 'border-brand-orange bg-brand-orange text-[#09090b]'
                        : 'border-white/[0.08] bg-[#0b0d12] text-text-secondary hover:border-white/[0.16] hover:text-text-primary'
                    }`}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>
            <span className="whitespace-nowrap font-sans text-[13px] tabular-nums text-text-muted">
              Còn <strong className="text-brand-orange"><AnimatedNumber value={totalCount} /></strong> mục chờ xử lý
            </span>
          </section>
        </motion.div>

        {errorMsg && <InlineBanner variant="error" title="Không thể xử lý" description={errorMsg} />}

        {/* Queue List */}
        {isLoading ? (
          <ListRowsSkeleton rows={4} label="Đang tải hàng đợi cần xử lý..." />
        ) : items.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24 }}
            className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-8 text-center backdrop-blur-md"
          >
            <p className="font-display text-[19px] font-bold text-emerald-400">
              Không còn mục nào chờ xử lý
            </p>
            <p className="mt-[6px] font-sans text-[13px] text-text-muted">
              Tất cả trường hợp ngoại lệ thanh toán và hoàn tiền trong bộ lọc đã được giải quyết.
            </p>
          </motion.div>
        ) : (
          <div className="flex flex-col gap-[14px]">
            {items.map((item, idx) => {
              const meta = getTypeMeta(item.type)
              const isBusy = processingId === item.id
              return (
                <motion.div
                  key={`${item.sourceType}-${item.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: Math.min(idx * 0.04, 0.2) }}
                  className="rounded-xl border border-white/[0.08] bg-[#0e0e12]/90 p-5 backdrop-blur-md"
                >
                  <article className="flex flex-col gap-[14px]">
                    <div className="flex flex-wrap items-start justify-between gap-[12px]">
                      <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
                        <div className="flex flex-wrap items-center gap-[10px]">
                          <StatusDot tone={meta.tone} label={meta.label} className="whitespace-nowrap" />
                          <span className="whitespace-nowrap font-mono text-[13px] font-semibold text-brand-orange">
                            {item.referenceCode}
                          </span>
                        </div>
                        <h2 className="break-words font-display text-[19px] font-bold tracking-[-0.01em] text-text-primary">
                          {item.targetName}
                        </h2>
                        <p className="flex flex-wrap items-center gap-x-1.5 font-sans text-[13px] text-text-secondary">
                          <span className="whitespace-nowrap">
                            Học viên:{' '}
                            <strong className="text-text-primary">{item.memberName}</strong> (
                            <span className="font-mono">{item.memberCode}</span>)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            Phải thu:{' '}
                            <strong className="tabular-nums text-text-primary">
                              {item.expectedAmount === null ? '—' : formatVnd(item.expectedAmount)}
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            Đã nhận:{' '}
                            <strong className="tabular-nums text-emerald-400">
                              {formatVnd(item.receivedAmount)}
                            </strong>
                          </span>
                        </p>
                        <p className="break-words font-sans text-[13px] text-amber-300">
                          {formatNeedsActionReason(item.reason)}
                        </p>
                      </div>

                      <div className="shrink-0">
                        <TableActionGroup>
                          {item.type === 'NEEDS_ACTION' && canResolvePayment && (
                            <>
                              <TableIconAction
                                label="Chấp nhận đơn"
                                aria-label="Chấp nhận đơn"
                                disabled={isBusy}
                                icon={<Check className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => {
                                  setErrorMsg(null)
                                  setAcceptTarget({ id: item.id, sourceType: item.sourceType, referenceCode: item.referenceCode })
                                }}
                              />
                              <TableIconAction
                                label="Chuyển lớp"
                                aria-label="Chuyển lớp"
                                disabled={isBusy}
                                icon={<ArrowRightLeft className="h-4 w-4" aria-hidden="true" />}
                                onClick={() => {
                                  setTransferTarget(item)
                                  setSelectedTargetClassId(
                                    String(item.availableTargetClasses?.[0]?.id ?? ''),
                                  )
                                  setTransferNote('')
                                  setErrorMsg(null)
                                }}
                              />
                            </>
                          )}
                          {canRecordRefund && (
                            <TableIconAction
                              label="Ghi nhận đã hoàn tiền"
                              aria-label="Ghi nhận đã hoàn tiền"
                              tone="accent"
                              disabled={isBusy}
                              icon={<Banknote className="h-4 w-4" aria-hidden="true" />}
                              onClick={() => {
                                setRefundTarget(item)
                                setRefundAmount(String(item.receivedAmount))
                                setRefundReferenceCode('')
                                setRefundReason(refundNoteFor(item.reason))
                                setErrorMsg(null)
                              }}
                            />
                          )}
                        </TableActionGroup>
                      </div>
                    </div>
                  </article>
                </motion.div>
              )
            })}
          </div>
        )}

        {/* Recorded refunds: separate from the queue above, which only holds refunds still waiting to be recorded. */}
        {canRecordRefund && (
          <RefundHistoryPanel
            refreshKey={historyRefreshKey}
            description="Các khoản hoàn tiền đã được ghi nhận, khoản mới nhất ở trên cùng. Khoản đang chờ hoàn tiền nằm ở danh sách phía trên."
          />
        )}

        {acceptTarget && (
          <AcceptPaymentConfirmDialog
            item={accepting ? acceptedSnapshot : liveAcceptItem}
            chosenReferenceCode={acceptTarget.referenceCode}
            canConfirm={canConfirmAccept}
            busy={accepting}
            onConfirm={() => {
              void handleConfirmAccept()
            }}
            onCancel={() => setAcceptTarget(null)}
          />
        )}

        {/* Transfer Class Modal */}
        {transferTarget && (
          <ManagementDialog
            title={`Chuyển lớp · ${transferTarget.referenceCode}`}
            compact
            onClose={() => {
              if (processingId !== transferTarget.id) setTransferTarget(null)
            }}
          >
            <div className="flex flex-col gap-[16px]">
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Lớp đích *
                </span>
                {transferTarget.availableTargetClasses &&
                transferTarget.availableTargetClasses.length > 0 ? (
                  <Select
                    value={selectedTargetClassId}
                    onChange={(e) => setSelectedTargetClassId(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  >
                    {transferTarget.availableTargetClasses.map((cls) => (
                      <option key={cls.id} value={String(cls.id)}>
                        {cls.name} (còn {cls.seatsLeft} chỗ)
                      </option>
                    ))}
                  </Select>
                ) : (
                  <input
                    type="number"
                    placeholder="Nhập mã lớp đích (classId)..."
                    value={selectedTargetClassId}
                    onChange={(e) => setSelectedTargetClassId(e.target.value)}
                    className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                  />
                )}
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Ghi chú xử lý (tùy chọn)
                </span>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Khách đồng ý chuyển sang lớp khác..."
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setTransferTarget(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={processingId === transferTarget.id}
                  loadingText="Đang chuyển lớp..."
                  onClick={() => {
                    void handleConfirmTransfer()
                  }}
                >
                  Xác nhận chuyển lớp
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}

        {/* Record Refund Modal (POST /api/refunds) */}
        {refundTarget && (
          <ManagementDialog
            title={`Ghi nhận hoàn tiền · ${refundTarget.referenceCode}`}
            compact
            onClose={() => {
              if (processingId !== refundTarget.id) setRefundTarget(null)
            }}
          >
            <div className="flex flex-col gap-[16px]">
              <p className="font-sans text-[13px] text-text-secondary">
                Học viên: <strong className="text-text-primary">{refundTarget.memberName}</strong>
              </p>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Số tiền đã hoàn (₫) *
                </span>
                <input
                  type="text"
                  value={formatVnd(Number(refundAmount) || 0)}
                  readOnly
                  className="h-[40px] cursor-not-allowed rounded-lg border border-white/[0.08] bg-white/[0.03] px-[12px] font-mono text-[15px] font-bold tabular-nums text-emerald-400 focus:outline-none"
                />
                <span className="font-sans text-[11px] text-text-muted">
                  Tự động khớp đúng số tiền trung tâm đã ghi nhận thu từ học viên.
                </span>
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Ngày chuyển tiền hoàn *
                </span>
                <DatePicker
                  required
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-sans text-[13px] text-text-primary scheme-dark focus:border-brand-orange focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Mã tham chiếu giao dịch hoàn tiền *
                </span>
                <input
                  type="text"
                  value={refundReferenceCode}
                  onChange={(e) => setRefundReferenceCode(e.target.value)}
                  placeholder="VD: FT263370918273 hoặc PHIEUCHI012"
                  className="h-[40px] rounded-lg border border-white/[0.09] bg-[#0b0d12] px-[12px] font-mono text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-[6px]">
                <span className="font-sans text-[12px] font-medium text-text-secondary">
                  Lý do hoàn tiền *
                </span>
                <textarea
                  rows={2}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="rounded-lg border border-white/[0.09] bg-[#0b0d12] p-[10px] font-sans text-[13px] text-text-primary focus:border-brand-orange focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-[10px]">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={processingId === refundTarget.id}
                  onClick={() => setRefundTarget(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  isLoading={processingId === refundTarget.id}
                  loadingText="Đang ghi nhận..."
                  onClick={() => {
                    void handleConfirmRefund()
                  }}
                >
                  Xác nhận đã hoàn tiền
                </Button>
              </div>
            </div>
          </ManagementDialog>
        )}
      </div>
    </ReceptionPortalLayout>
  )
}
